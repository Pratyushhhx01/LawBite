/**
 * AI provider registry (NVIDIA NIM with dynamic discovery and auto-failover).
 *
 * LawBite routes all chat, document review, contract analysis, and title
 * generation through NVIDIA NIM's OpenAI-compatible endpoint. Because NVIDIA
 * periodically retires older models and adds new ones, this module combines:
 *  - A curated baseline list of verified fast NVIDIA chat & vision models.
 *  - Dynamic discovery via `lib/nvidia-models.ts` (`GET /v1/models`, cached
 *    for 6 hours, filtered to lightweight chat-capable models).
 *  - In-memory circuit-breaker health tracking so retired (404/410), rate-limited
 *    (429), or slow/erroring models are automatically skipped and retried later.
 */

import {
  fetchNvidiaChatModelIds,
  isModelOnCooldown,
  orderIdsByHealth,
  recordModelFailure,
  recordModelSuccess,
  resetModelHealthCache,
} from "./nvidia-models";

export {
  recordModelFailure,
  recordModelSuccess,
  isModelOnCooldown,
  resetModelHealthCache,
};

export type ProviderId = "nvidia";

/**
 * How much the model deliberates before answering. `instant` is mapped to
 * `low` for NVIDIA since NVIDIA NIM accepts `low` | `medium` | `high`.
 */
export type ReasoningEffort = "instant" | "low" | "medium" | "high";

const EFFORT_RANK: Record<ReasoningEffort, number> = {
  instant: 0,
  low: 1,
  medium: 2,
  high: 3,
};

export type ProviderCapabilities = {
  topP: boolean;
  reasoningEffort: boolean;
  stop: boolean;
  maxTokens: boolean;
  maxCompletionTokens: boolean;
  realtime: boolean;
};

export type ProviderInfo = {
  id: ProviderId;
  name: string;
  baseUrl: string;
  apiKeyEnv: string;
  docsUrl: string;
  description: string;
  capabilities: ProviderCapabilities;
  supportedReasoningEfforts: ReasoningEffort[];
};

export const PROVIDERS: Record<ProviderId, ProviderInfo> = {
  nvidia: {
    id: "nvidia",
    name: "NVIDIA",
    baseUrl: "https://integrate.api.nvidia.com/v1/chat/completions",
    apiKeyEnv: "NVIDIA_API_KEY",
    docsUrl: "https://build.nvidia.com",
    description:
      "NVIDIA NIM models — dynamically discovered with automatic failover.",
    capabilities: {
      topP: true,
      reasoningEffort: true,
      stop: false,
      maxTokens: true,
      maxCompletionTokens: false,
      realtime: false,
    },
    supportedReasoningEfforts: ["low", "medium", "high"],
  },
};

export type ModelInfo = {
  /** Stable UI id: `"nvidia:<apiModel>"`. */
  id: string;
  provider: ProviderId;
  /** Model id sent to the provider API. */
  apiModel: string;
  /** Full display name. */
  label: string;
  /** Compact display name for chips/toolbars. */
  shortLabel: string;
  description: string;
  contextLength: number;
  maxOutput: number;
  /** Can accept image input. */
  vision: boolean;
  /** Emits hidden reasoning tokens (counts against `max_tokens`). */
  reasoning: boolean;
  /** Preferred model for general chat when nothing is selected. */
  isDefault?: boolean;
  /** Preferred fallback when the default model is unavailable. */
  isFallback?: boolean;
  /** True when discovered dynamically from NVIDIA `/v1/models`. */
  dynamic?: boolean;
};

/** Curated baseline catalogue, ordered by measured speed and quality. */
export const MODELS: ModelInfo[] = [
  {
    id: "nvidia:poolside/laguna-xs-2.1",
    provider: "nvidia",
    apiModel: "poolside/laguna-xs-2.1",
    label: "Laguna XS 2.1 (NVIDIA)",
    shortLabel: "Laguna XS 2.1",
    description:
      "Fastest verified direct-response NVIDIA NIM model. Primary default model.",
    contextLength: 128_000,
    maxOutput: 16_384,
    vision: false,
    reasoning: false,
    isDefault: true,
  },
  {
    id: "nvidia:nvidia/nemotron-3.5-lightning-30b-a3b",
    provider: "nvidia",
    apiModel: "nvidia/nemotron-3.5-lightning-30b-a3b",
    label: "Nemotron 3.5 Lightning 30B (NVIDIA)",
    shortLabel: "Nemotron Lightning",
    description:
      "NVIDIA NIM lightweight reasoning model. Fast first-line fallback.",
    contextLength: 128_000,
    maxOutput: 16_384,
    vision: false,
    reasoning: true,
    isFallback: true,
  },
  {
    id: "nvidia:nvidia/nemotron-3-super-120b-a12b",
    provider: "nvidia",
    apiModel: "nvidia/nemotron-3-super-120b-a12b",
    label: "Nemotron 3 Super 120B (NVIDIA)",
    shortLabel: "Nemotron Super 120B",
    description:
      "NVIDIA NIM large model with strong reasoning.",
    contextLength: 128_000,
    maxOutput: 16_384,
    vision: false,
    reasoning: true,
  },
  {
    id: "nvidia:meta/muse-glimmer-30b",
    provider: "nvidia",
    apiModel: "meta/muse-glimmer-30b",
    label: "Muse Glimmer 30B (NVIDIA)",
    shortLabel: "Muse Glimmer 30B",
    description:
      "NVIDIA NIM general-purpose model. Secondary curated fallback.",
    contextLength: 128_000,
    maxOutput: 16_384,
    vision: false,
    reasoning: true,
  },
  {
    id: "nvidia:meta/llama-3.2-90b-vision-instruct",
    provider: "nvidia",
    apiModel: "meta/llama-3.2-90b-vision-instruct",
    label: "Llama 3.2 90B Vision (NVIDIA)",
    shortLabel: "Llama 3.2 Vision",
    description:
      "NVIDIA NIM vision model used to review scanned documents and document images.",
    contextLength: 128_000,
    maxOutput: 4_096,
    vision: true,
    reasoning: false,
  },
  {
    id: "nvidia:nvidia/nemotron-3.5-super-vl-120b-a12b",
    provider: "nvidia",
    apiModel: "nvidia/nemotron-3.5-super-vl-120b-a12b",
    label: "Nemotron 3.5 VL 120B (NVIDIA)",
    shortLabel: "Nemotron VL",
    description:
      "Secondary NVIDIA vision model, used when the primary vision model is unavailable.",
    contextLength: 128_000,
    maxOutput: 4_096,
    vision: true,
    reasoning: false,
  },
];

/** The vision model always handles document review, regardless of the requested model. */
export const VISION_MODEL_ID = "nvidia:meta/llama-3.2-90b-vision-instruct";

const MODEL_BY_ID = new Map(MODELS.map((m) => [m.id, m]));

function createDynamicModelInfo(apiModel: string): ModelInfo {
  const shortName = apiModel.includes("/")
    ? apiModel.split("/").pop() ?? apiModel
    : apiModel;
  return {
    id: `nvidia:${apiModel}`,
    provider: "nvidia",
    apiModel,
    label: `${shortName} (NVIDIA Dynamic)`,
    shortLabel: shortName,
    description:
      "Dynamically discovered NVIDIA NIM chat model selected via health/latency ranking.",
    contextLength: 128_000,
    maxOutput: 8_192,
    vision: false,
    reasoning: /reason|r1|nemotron|think/i.test(apiModel),
    dynamic: true,
  };
}

/** Look up a model by its full id, bare API id, or short label (case-insensitive). */
export function getModel(
  identifier: string | null | undefined,
): ModelInfo | null {
  if (!identifier) return null;
  const raw = identifier.trim();
  if (!raw) return null;

  const direct = MODEL_BY_ID.get(raw);
  if (direct) return direct;

  const lower = raw.toLowerCase();
  for (const m of MODELS) {
    if (
      m.id.toLowerCase() === lower ||
      m.apiModel.toLowerCase() === lower ||
      m.label.toLowerCase() === lower ||
      m.shortLabel.toLowerCase() === lower
    ) {
      return m;
    }
  }
  return null;
}

export function getDefaultModel(): ModelInfo {
  return MODELS.find((m) => m.isDefault) ?? MODELS[0];
}

export function getFallbackModel(): ModelInfo {
  return MODELS.find((m) => m.isFallback) ?? MODELS[MODELS.length - 1];
}

export function getVisionModel(): ModelInfo {
  return getModel(VISION_MODEL_ID) ?? MODELS[MODELS.length - 1];
}

export function getProvider(id: ProviderId): ProviderInfo {
  return PROVIDERS[id];
}

/** True when the provider's API key is present in the environment. */
export function isProviderConfigured(id: ProviderId = "nvidia"): boolean {
  return Boolean(process.env[PROVIDERS[id].apiKeyEnv]);
}

export function getProviderApiKey(id: ProviderId = "nvidia"): string | undefined {
  return process.env[PROVIDERS[id].apiKeyEnv];
}

/** Models that can serve the given conversation, most-preferred first. */
export function listModels(opts?: { visionOnly?: boolean }): ModelInfo[] {
  if (!opts?.visionOnly) return MODELS;
  return MODELS.filter((m) => m.vision);
}

/**
 * Synchronous candidate chain builder (uses curated models ordered by health).
 * Used by legacy callers and unit tests; `buildDynamicCandidateChain` extends
 * this with live NVIDIA `/v1/models` discovery.
 */
export function buildCandidateChain(opts: {
  requestedModelId?: string | null;
  needsVision?: boolean;
  includeUnconfigured?: boolean;
} = {}): ModelInfo[] {
  const { needsVision = false, includeUnconfigured = false } = opts;

  if (needsVision) {
    const visionModels = MODELS.filter(
      (m) => m.vision && (includeUnconfigured || isProviderConfigured(m.provider)),
    );
    const orderedIds = orderIdsByHealth(visionModels.map((m) => m.id));
    const ordered = orderedIds
      .map((id) => visionModels.find((m) => m.id === id))
      .filter((m): m is ModelInfo => Boolean(m));
    return ordered.length > 0 ? ordered : [getVisionModel()];
  }

  const requested = getModel(opts.requestedModelId) ?? getDefaultModel();
  const base = MODELS.filter(
    (m) => !m.vision && (includeUnconfigured || isProviderConfigured(m.provider)),
  );
  const rawList: ModelInfo[] = [];
  const push = (m: ModelInfo | null | undefined) => {
    if (!m || m.vision || rawList.some((c) => c.id === m.id)) return;
    rawList.push(m);
  };

  push(requested);
  for (const m of base) push(m);

  const orderedIds = orderIdsByHealth(rawList.map((m) => m.id));
  const ordered = orderedIds
    .map((id) => rawList.find((m) => m.id === id))
    .filter((m): m is ModelInfo => Boolean(m));

  return ordered.length > 0 ? ordered : [requested];
}

/**
 * Async dynamic candidate chain builder for NVIDIA NIM.
 * Combines curated models with live, filtered, lightweight models discovered
 * from NVIDIA's `/v1/models` endpoint (cached for 6h), ordered by circuit-breaker
 * health so retired or slow models are skipped automatically.
 */
export async function buildDynamicCandidateChain(opts: {
  requestedModelId?: string | null;
  needsVision?: boolean;
  includeUnconfigured?: boolean;
  maxDynamicModels?: number;
  forceRefresh?: boolean;
  fetchFn?: typeof fetch;
} = {}): Promise<ModelInfo[]> {
  const {
    needsVision = false,
    maxDynamicModels = 8,
    forceRefresh = false,
    fetchFn,
  } = opts;

  const curated = buildCandidateChain(opts);
  if (needsVision) return curated;

  const apiKey = getProviderApiKey("nvidia");
  if (!apiKey) return curated;

  const discoveredIds = await fetchNvidiaChatModelIds(apiKey, {
    forceRefresh,
    fetchFn,
  });

  if (discoveredIds.length === 0) return curated;

  const seen = new Set(curated.map((m) => m.apiModel.toLowerCase()));
  const dynamicModels: ModelInfo[] = [];
  for (const id of discoveredIds) {
    if (dynamicModels.length >= maxDynamicModels) break;
    if (seen.has(id.toLowerCase())) continue;
    seen.add(id.toLowerCase());
    dynamicModels.push(createDynamicModelInfo(id));
  }

  const combined = [...curated, ...dynamicModels];
  const byId = new Map(combined.map((m) => [m.id, m]));
  const orderedIds = orderIdsByHealth(combined.map((m) => m.id));
  return orderedIds
    .map((id) => byId.get(id))
    .filter((m): m is ModelInfo => Boolean(m));
}

export type ChatRequestParams = {
  messages: unknown[];
  maxTokens: number;
  temperature?: number;
  topP?: number;
  stream?: boolean;
  reasoningEffort?: ReasoningEffort;
  realtime?: boolean;
  stop?: string[];
};

/**
 * Pick the level a provider actually accepts, closest to (but never cheaper
 * than) what was asked for. NVIDIA does not have `instant`, so `instant` maps
 * to `low`.
 */
export function coerceReasoningEffort(
  provider: ProviderId,
  effort: ReasoningEffort,
): ReasoningEffort | null {
  const supported = [...PROVIDERS[provider].supportedReasoningEfforts].sort(
    (a, b) => EFFORT_RANK[a] - EFFORT_RANK[b],
  );
  if (supported.length === 0) return null;
  const wanted = EFFORT_RANK[effort];
  return (
    supported.find((e) => EFFORT_RANK[e] >= wanted) ??
    supported[supported.length - 1]
  );
}

/**
 * Adapt a logical chat request to NVIDIA NIM, dropping unsupported parameters.
 */
export function buildProviderPayload(
  model: ModelInfo,
  params: ChatRequestParams,
): Record<string, unknown> {
  const caps = PROVIDERS[model.provider].capabilities;
  const payload: Record<string, unknown> = {
    model: model.apiModel,
    messages: params.messages,
    temperature: params.temperature ?? 1.0,
    stream: params.stream ?? true,
  };
  if (caps.maxCompletionTokens)
    payload.max_completion_tokens = params.maxTokens;
  else if (caps.maxTokens) payload.max_tokens = params.maxTokens;
  if (caps.topP && params.topP !== undefined) payload.top_p = params.topP;
  if (caps.reasoningEffort && params.reasoningEffort) {
    const effort = coerceReasoningEffort(
      model.provider,
      params.reasoningEffort,
    );
    if (effort) payload.reasoning_effort = effort;
  }
  if (caps.realtime && params.realtime) payload.realtime = true;
  if (caps.stop && params.stop?.length) payload.stop = params.stop;
  return payload;
}

/**
 * Reasoning models spend a chunk of `max_tokens` on hidden reasoning before the
 * first visible token. Enforce a safe floor so replies don't come back empty.
 */
export const MIN_REASONING_MAX_TOKENS = 4_096;

export function ensureReasoningBudget(
  model: ModelInfo,
  maxTokens: number,
): number {
  if (!model.reasoning) return maxTokens;
  return Math.max(maxTokens, MIN_REASONING_MAX_TOKENS);
}

/**
 * True when an HTTP status means "this model is unusable right now, try the
 * next candidate". Includes 404/410 (retired NVIDIA model), 401/403 (key/tier
 * denied for that model), 429 (rate limit), and 5xx (provider errors).
 */
export function isRetryableProviderStatus(status: number): boolean {
  return (
    status === 401 ||
    status === 403 ||
    status === 404 ||
    status === 410 ||
    status === 429 ||
    status >= 500
  );
}

export function defaultReasoningEffort(
  conversationType: string | null | undefined,
): ReasoningEffort {
  switch (conversationType) {
    case "analysis":
      return "low";
    case "draft":
      return "medium";
    case "review":
      return "medium";
    default:
      return "instant";
  }
}

export function reasoningEffortOverride(): ReasoningEffort | null {
  const raw = process.env.CHAT_REASONING_EFFORT?.trim().toLowerCase();
  const valid: ReasoningEffort[] = ["instant", "low", "medium", "high"];
  return valid.find((v) => v === raw) ?? null;
}

export function resolveReasoningEffort(
  conversationType: string | null | undefined,
): ReasoningEffort {
  return reasoningEffortOverride() ?? defaultReasoningEffort(conversationType);
}
