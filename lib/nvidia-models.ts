/**
 * Dynamic NVIDIA NIM model discovery and circuit-breaker health tracker.
 *
 * NVIDIA periodically retires older models and introduces new ones with varying
 * latency characteristics. This module:
 *  1. Fetches active models from `GET /v1/models` and caches them for 6 hours.
 *  2. Filters out non-chat models (embeddings, rerankers, vision, audio, guards).
 *  3. Ranks eligible chat models so lightweight, low-latency models are tried first.
 *  4. Tracks per-model health in memory (circuit breaker):
 *     - 404 / 410 (retired/not found) -> 24 hour cooldown
 *     - 429 / 5xx / timeout / stream error -> 10m -> 30m -> 60m cooldown
 *     - Success -> resets fail count and updates EMA latency
 *
 * Always falls back gracefully to the curated static catalogue if `/v1/models`
 * is unreachable, so user requests never fail due to discovery errors.
 */

export const NVIDIA_MODELS_ENDPOINT =
  "https://integrate.api.nvidia.com/v1/models";

export const MODELS_CACHE_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours
export const RETIRED_COOLDOWN_MS = 24 * 60 * 60 * 1000; // 24 hours
export const FETCH_TIMEOUT_MS = 5_000;

const TRANSIENT_COOLDOWN_STEPS_MS = [
  10 * 60 * 1000, // 1st failure: 10 min
  30 * 60 * 1000, // 2nd failure: 30 min
  60 * 60 * 1000, // 3rd+ failure: 60 min
];

/** Patterns that identify non-chat / non-text-generation models in NVIDIA NIM. */
const NON_CHAT_PATTERNS: RegExp[] = [
  /embed/i,
  /rerank/i,
  /reward/i,
  /parse/i,
  /clip/i,
  /flux/i,
  /stable-diffusion/i,
  /sdxl/i,
  /whisper/i,
  /\btts\b/i,
  /\basr\b/i,
  /\bocr\b/i,
  /\bbge\b/i,
  /retriever/i,
  /guard/i,
  /safety/i,
  /moderation/i,
  /neva/i,
  /kosmos/i,
  /deplot/i,
  /paligemma/i,
  /\bvila\b/i,
  /\bfuyu\b/i,
  /vision/i,
  /-vl-/i,
  /\bvl\b/i,
  /translate/i,
  /parakeet/i,
  /riva/i,
  /nvclip/i,
  /e5-/i,
  /gte-/i,
  /minilm/i,
];

export type ModelHealthState = {
  failCount: number;
  cooldownUntil: number;
  lastErrorStatus?: number;
  lastErrorReason?: string;
  avgLatencyMs?: number;
  lastUpdatedAt: number;
};

type ModelsCache = {
  ids: string[];
  fetchedAt: number;
};

const healthMap = new Map<string, ModelHealthState>();
let modelsCache: ModelsCache | null = null;

/** True when a model ID from NVIDIA `/v1/models` is suitable for text chat. */
export function isEligibleChatModel(modelId: string): boolean {
  const id = modelId.trim();
  if (!id) return false;
  return !NON_CHAT_PATTERNS.some((re) => re.test(id));
}

/**
 * Lower score = higher priority (tried earlier).
 * Favors lightweight, fast instruct/chat models over massive slow models.
 */
export function scoreModelForFastChat(modelId: string): number {
  const lower = modelId.toLowerCase();
  let score = 50;

  // Prefer fast/lightweight naming cues
  if (/lightning|flash|turbo|mini|nano|fast/.test(lower)) score -= 25;
  if (/instruct|chat/.test(lower)) score -= 10;

  // Extract parameter size hint if present (e.g., 8b, 30b, 70b, 120b, 405b)
  const sizeMatch = lower.match(/(?:^|[-_/])(\d+(?:\.\d+)?)b(?:[-_/]|$)/);
  if (sizeMatch) {
    const billions = parseFloat(sizeMatch[1]);
    if (billions <= 12) score -= 20;
    else if (billions <= 35) score -= 12;
    else if (billions <= 75) score += 0;
    else if (billions <= 130) score += 10;
    else score += 30; // 200B+ / 405B tends to be slower
  }

  // Prefer well-known reliable families
  if (/nemotron/.test(lower)) score -= 8;
  if (/llama-3/.test(lower)) score -= 6;
  if (/qwen/.test(lower)) score -= 5;
  if (/mistral|mixtral/.test(lower)) score -= 4;
  if (/gemma/.test(lower)) score -= 4;

  // Factor in observed latency when available
  const health = healthMap.get(modelId);
  if (health?.avgLatencyMs !== undefined) {
    score += Math.min(40, Math.round(health.avgLatencyMs / 250));
  }

  return score;
}

/** Record a successful response for a model, clearing its cooldown. */
export function recordModelSuccess(modelId: string, latencyMs?: number): void {
  const prev = healthMap.get(modelId);
  const avgLatencyMs =
    latencyMs !== undefined
      ? prev?.avgLatencyMs !== undefined
        ? Math.round(prev.avgLatencyMs * 0.7 + latencyMs * 0.3)
        : Math.round(latencyMs)
      : prev?.avgLatencyMs;

  healthMap.set(modelId, {
    failCount: 0,
    cooldownUntil: 0,
    avgLatencyMs,
    lastUpdatedAt: Date.now(),
  });
}

/** Record a failure for a model and place it on an appropriate cooldown. */
export function recordModelFailure(
  modelId: string,
  opts: { status?: number; reason?: string } = {},
): void {
  const now = Date.now();
  const prev = healthMap.get(modelId);
  const failCount = (prev?.failCount ?? 0) + 1;
  const isRetired = opts.status === 404 || opts.status === 410;

  const cooldownMs = isRetired
    ? RETIRED_COOLDOWN_MS
    : TRANSIENT_COOLDOWN_STEPS_MS[
        Math.min(failCount - 1, TRANSIENT_COOLDOWN_STEPS_MS.length - 1)
      ];

  healthMap.set(modelId, {
    failCount,
    cooldownUntil: now + cooldownMs,
    lastErrorStatus: opts.status,
    lastErrorReason: opts.reason,
    avgLatencyMs: prev?.avgLatencyMs,
    lastUpdatedAt: now,
  });
}

export function isModelOnCooldown(
  modelId: string,
  now: number = Date.now(),
): boolean {
  const state = healthMap.get(modelId);
  if (!state) return false;
  return state.cooldownUntil > now;
}

export function getModelHealth(modelId: string): ModelHealthState | null {
  return healthMap.get(modelId) ?? null;
}

export function getAllModelHealth(): Record<string, ModelHealthState> {
  return Object.fromEntries(healthMap.entries());
}

/** Clear cached model list and health states (useful for tests). */
export function resetModelHealthCache(): void {
  healthMap.clear();
  modelsCache = null;
}

/**
 * Fetch active chat-eligible model IDs from NVIDIA NIM `/v1/models`.
 * Results are cached in memory for `MODELS_CACHE_TTL_MS`.
 */
export async function fetchNvidiaChatModelIds(
  apiKey: string | undefined,
  opts: {
    forceRefresh?: boolean;
    fetchFn?: typeof fetch;
    now?: number;
  } = {},
): Promise<string[]> {
  if (!apiKey) return [];
  const now = opts.now ?? Date.now();

  if (
    !opts.forceRefresh &&
    modelsCache &&
    now - modelsCache.fetchedAt < MODELS_CACHE_TTL_MS
  ) {
    return modelsCache.ids;
  }

  const doFetch = opts.fetchFn ?? fetch;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

  try {
    const res = await doFetch(NVIDIA_MODELS_ENDPOINT, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        Accept: "application/json",
      },
      signal: controller.signal,
    });
    if (!res.ok) {
      return modelsCache?.ids ?? [];
    }
    const json = (await res.json()) as { data?: Array<{ id?: unknown }> };
    const rawIds = Array.isArray(json?.data)
      ? json.data
          .map((item) => (typeof item?.id === "string" ? item.id.trim() : ""))
          .filter(Boolean)
      : [];

    const filtered = rawIds
      .filter(isEligibleChatModel)
      .sort((a, b) => scoreModelForFastChat(a) - scoreModelForFastChat(b));

    if (filtered.length > 0) {
      modelsCache = { ids: filtered, fetchedAt: now };
    }
    return filtered.length > 0 ? filtered : (modelsCache?.ids ?? []);
  } catch {
    // Graceful degradation: return stale cache if available, else empty so
    // caller falls back to the static curated list.
    return modelsCache?.ids ?? [];
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Filter and order a list of model IDs by health:
 *  - Healthy models first (preserving caller order).
 *  - If ALL models are on cooldown, return them ordered by earliest cooldown
 *    expiry so the caller always has a last-resort candidate to try.
 */
export function orderIdsByHealth(
  ids: string[],
  now: number = Date.now(),
): string[] {
  const unique = [...new Set(ids)];
  const healthy = unique.filter((id) => !isModelOnCooldown(id, now));
  if (healthy.length > 0) return healthy;

  return unique.sort((a, b) => {
    const ca = healthMap.get(a)?.cooldownUntil ?? 0;
    const cb = healthMap.get(b)?.cooldownUntil ?? 0;
    return ca - cb;
  });
}
