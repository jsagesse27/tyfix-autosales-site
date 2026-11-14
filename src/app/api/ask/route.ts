// POST /api/ask: the admin's "talk to the data" box. Admins only. The model
// answers through askTools(), which read the sheet and named lead columns
// and write nothing. Conversations are not stored.
import { streamText, convertToModelMessages, stepCountIs, type UIMessage } from 'ai';
import { requireAdmin } from '@/lib/auth-guard';
import { isRateLimited } from '@/lib/rate-limiter';
import { getModel, markRateLimited, markSuccess } from '@/lib/ai/llm-router';
import { askTools } from '@/lib/ask/tools';
import { askSystemPrompt } from '@/lib/ask/system-prompt';
import { nyDateKey } from '@/lib/ny-time';

export const maxDuration = 45;

const PROVIDER_TIMEOUT_MS = 30_000;
/** Earlier turns kept for follow-ups ("and for Toyota?"); older ones are dropped. */
const KEEP_MESSAGES = 12;

const json = (status: number, error: string) =>
  new Response(JSON.stringify({ error }), { status, headers: { 'Content-Type': 'application/json' } });

export async function POST(req: Request) {
  const user = await requireAdmin();
  if (!user) return new Response(null, { status: 401 });
  if (isRateLimited(user.id, 'ask', 30, 10 * 60_000)) return json(429, 'That’s a lot of questions. Give it a few minutes.');

  let messages: UIMessage[];
  try {
    ({ messages } = await req.json());
  } catch {
    return json(400, 'Invalid request');
  }
  if (!Array.isArray(messages) || messages.length === 0) return json(400, 'Ask a question first.');

  const modelMessages = await convertToModelMessages(messages.slice(-KEEP_MESSAGES));
  const system = askSystemPrompt(nyDateKey(new Date()));
  const tools = askTools();

  // Same failover as /api/chat: a provider that throws on start is cooled down and the next is tried.
  for (let attempt = 0; attempt < 3; attempt++) {
    const { model, providerName } = getModel({ prefer: 'gemini' });
    try {
      const result = streamText({
        model,
        system,
        messages: modelMessages,
        tools,
        stopWhen: stepCountIs(4),
        temperature: 0.2,
        maxOutputTokens: 600,
        abortSignal: AbortSignal.timeout(PROVIDER_TIMEOUT_MS),
        // A 429 arrives here, inside the stream, not in the catch below: cool the provider down so the next question fails over.
        onError: ({ error }) => {
          markRateLimited(providerName, (error as { statusCode?: number })?.statusCode === 429 ? 60_000 : 30_000);
          console.error(`[Ask] ${providerName} stream error:`, (error as Error)?.message ?? 'unknown');
        },
        onFinish: () => markSuccess(providerName),
      });
      return result.toUIMessageStreamResponse();
    } catch (error) {
      const status = (error as { status?: number })?.status;
      markRateLimited(providerName, status === 429 ? 60_000 : 30_000);
      console.error(`[Ask] ${providerName} failed:`, (error as Error)?.message ?? 'unknown');
    }
  }
  return json(503, 'The AI is busy. Try again in a minute.');
}
