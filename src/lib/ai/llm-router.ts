import { createGroq } from '@ai-sdk/groq';
import { createGoogleGenerativeAI } from '@ai-sdk/google';
import { createOpenAICompatible } from '@ai-sdk/openai-compatible';
import type { LanguageModel } from 'ai';

/**
 * TyFix AI Bot — Triple-LLM Failover Router
 *
 * Priority: Groq (fastest) → Gemini (generous free tier) → Cerebras (overflow)
 * On 429 or error, falls through to next provider.
 */

interface ProviderState {
  name: string;
  rateLimitedUntil: number; // timestamp when rate limit expires
  errorCount: number;
}

const providerStates: Record<string, ProviderState> = {
  groq: { name: 'groq', rateLimitedUntil: 0, errorCount: 0 },
  gemini: { name: 'gemini', rateLimitedUntil: 0, errorCount: 0 },
  cerebras: { name: 'cerebras', rateLimitedUntil: 0, errorCount: 0 },
};

// Initialize providers
const groq = createGroq({
  apiKey: process.env.GROQ_API_KEY,
});

const google = createGoogleGenerativeAI({
  apiKey: process.env.GEMINI_API_KEY,
});

const cerebras = createOpenAICompatible({
  name: 'cerebras',
  baseURL: 'https://api.cerebras.ai/v1',
  apiKey: process.env.CEREBRAS_API_KEY,
});

interface ModelChoice {
  model: LanguageModel;
  providerName: string;
}

const MODELS: Record<string, () => LanguageModel> = {
  groq: () => groq('llama-3.3-70b-versatile'), // fastest TTFT, sub-200ms
  gemini: () => google('gemini-3.6-flash'), // fallback; its free tier caps requests per minute lowest
  cerebras: () => cerebras('llama-3.3-70b'), // overflow, 1M tokens/day
};

/**
 * Returns the best available LLM model based on current rate-limit state.
 * Falls through: Groq → Gemini → Cerebras. Groq first because its free tier is
 * the most generous on requests (checked 2026-11-15: about 30 a minute vs Gemini
 * Flash's 10–15). Ask and the brief used to prefer Gemini, and Ask stopped after
 * three questions, most likely on that cap (no log read).
 */
export function getModel(): ModelChoice {
  const now = Date.now();
  const order = ['groq', 'gemini', 'cerebras'];

  const free = order.find((name) => now > providerStates[name].rateLimitedUntil);
  // All rate-limited: use the one that expires soonest.
  const name = free ?? Object.values(providerStates).sort((a, b) => a.rateLimitedUntil - b.rateLimitedUntil)[0].name;
  return { model: MODELS[name](), providerName: name };
}

/**
 * Mark a provider as rate-limited. It will be skipped for the cooldown duration.
 */
export function markRateLimited(providerName: string, cooldownMs: number = 60_000) {
  if (providerStates[providerName]) {
    providerStates[providerName].rateLimitedUntil = Date.now() + cooldownMs;
    providerStates[providerName].errorCount++;
  }
}

/**
 * Reset a provider's rate limit state (e.g., after a successful request).
 */
export function markSuccess(providerName: string) {
  if (providerStates[providerName]) {
    providerStates[providerName].rateLimitedUntil = 0;
    providerStates[providerName].errorCount = 0;
  }
}
