// Server-only: the Monday brief and the monthly read. The rules compute
// every number and write a plain template; the model may only reword it.
import { generateText } from 'ai';
import { getModel, markRateLimited, markSuccess } from '@/lib/ai/llm-router';
import { weeklyTemplate, monthlyTemplate, keepsNumbers, type WeeklyFacts, type MonthlyFacts } from './rules';

/**
 * The model's rewording, or the template when the model fails, times out, or
 * states any number the template doesn't contain.
 */
async function reword(template: string): Promise<{ text: string; by: 'model' | 'template' }> {
  const { model, providerName } = getModel({ prefer: 'gemini' });
  try {
    const { text } = await generateText({
      model,
      system:
        'You rewrite a used-car dealer’s weekly numbers into at most 5 short, plain sentences for the owner, Ty. Keep every number exactly as written. Add no number, fact, advice or opinion that is not in the text. No greeting, no sign-off, no markdown.',
      prompt: template,
      temperature: 0.3,
      maxOutputTokens: 300,
      abortSignal: AbortSignal.timeout(20_000),
    });
    markSuccess(providerName);
    const out = text.trim();
    if (out && keepsNumbers(template, out)) return { text: out, by: 'model' };
    console.warn('Brief rewording added or changed a number; using the template.');
  } catch (e) {
    markRateLimited(providerName, 30_000);
    console.error('Brief rewording failed:', e instanceof Error ? e.message : 'unknown error');
  }
  return { text: template, by: 'template' };
}

export async function weeklyBrief(f: WeeklyFacts) {
  const { text, by } = await reword(weeklyTemplate(f));
  return { text, by, jason: weeklyTemplate(f, true) };
}

/** The monthly read is two or three lines already; it ships as the template. */
export function monthlyBrief(f: MonthlyFacts) {
  const text = monthlyTemplate(f);
  return { text, by: 'template' as const, jason: text };
}
