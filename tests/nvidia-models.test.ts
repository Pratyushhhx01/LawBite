import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  fetchNvidiaChatModelIds,
  getModelHealth,
  isEligibleChatModel,
  isModelOnCooldown,
  orderIdsByHealth,
  recordModelFailure,
  recordModelSuccess,
  RETIRED_COOLDOWN_MS,
  resetModelHealthCache,
  scoreModelForFastChat,
} from "@/lib/nvidia-models";
import {
  buildCandidateChain,
  buildDynamicCandidateChain,
  getDefaultModel,
  isRetryableProviderStatus,
  MODELS,
  PROVIDERS,
} from "@/lib/ai-providers";

describe("NVIDIA-only provider registry", () => {
  it("contains only NVIDIA provider and no Inception/Mercury models", () => {
    expect(Object.keys(PROVIDERS)).toEqual(["nvidia"]);
    expect(
      MODELS.every((m) => m.provider === "nvidia" && !/mercury|inception/i.test(m.id)),
    ).toBe(true);
    expect(getDefaultModel().provider).toBe("nvidia");
  });

  it("treats 404 and 410 as retryable so retired models fail over", () => {
    expect(isRetryableProviderStatus(404)).toBe(true);
    expect(isRetryableProviderStatus(410)).toBe(true);
    expect(isRetryableProviderStatus(429)).toBe(true);
    expect(isRetryableProviderStatus(500)).toBe(true);
    expect(isRetryableProviderStatus(503)).toBe(true);
    expect(isRetryableProviderStatus(400)).toBe(false);
  });
});

describe("nvidia-models dynamic discovery & filtering", () => {
  beforeEach(() => {
    resetModelHealthCache();
    vi.stubEnv("NVIDIA_API_KEY", "test-nvidia-key");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    resetModelHealthCache();
  });

  it("filters out non-chat models (embed, rerank, vision, audio, guard)", () => {
    expect(isEligibleChatModel("nvidia/nv-embedqa-e5-v5")).toBe(false);
    expect(isEligibleChatModel("nvidia/nv-rerankqa-mistral-4b-v3")).toBe(false);
    expect(isEligibleChatModel("meta/llama-3.2-90b-vision-instruct")).toBe(false);
    expect(isEligibleChatModel("nvidia/nemotron-3.5-super-vl-120b-a12b")).toBe(false);
    expect(isEligibleChatModel("openai/whisper-large-v3")).toBe(false);
    expect(isEligibleChatModel("black-forest-labs/flux.1-dev")).toBe(false);
    expect(isEligibleChatModel("nvidia/llama-3.1-nemoguard-8b-content-safety")).toBe(false);

    expect(isEligibleChatModel("meta/llama-3.3-70b-instruct")).toBe(true);
    expect(isEligibleChatModel("nvidia/nemotron-3.5-lightning-30b-a3b")).toBe(true);
    expect(isEligibleChatModel("qwen/qwen2.5-7b-instruct")).toBe(true);
  });

  it("scores lightweight/fast instruct models ahead of huge 405B models", () => {
    const fast = scoreModelForFastChat("nvidia/nemotron-3.5-lightning-30b-a3b");
    const small = scoreModelForFastChat("meta/llama-3.1-8b-instruct");
    const huge = scoreModelForFastChat("meta/llama-3.1-405b-instruct");

    expect(fast).toBeLessThan(huge);
    expect(small).toBeLessThan(huge);
  });

  it("fetches, filters, ranks, and caches models from /v1/models", async () => {
    const fetchFn = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        data: [
          { id: "nvidia/nv-embed-v1" },
          { id: "meta/llama-3.1-405b-instruct" },
          { id: "meta/llama-3.1-8b-instruct" },
          { id: "nvidia/nemotron-3.5-lightning-30b-a3b" },
          { id: "meta/llama-3.2-90b-vision-instruct" },
        ],
      }),
    }) as unknown as typeof fetch;

    const first = await fetchNvidiaChatModelIds("test-key", { fetchFn, now: 1_000 });
    expect(first).toContain("meta/llama-3.1-8b-instruct");
    expect(first).toContain("nvidia/nemotron-3.5-lightning-30b-a3b");
    expect(first).not.toContain("nvidia/nv-embed-v1");
    expect(first).not.toContain("meta/llama-3.2-90b-vision-instruct");
    expect(first.indexOf("nvidia/nemotron-3.5-lightning-30b-a3b")).toBeLessThan(
      first.indexOf("meta/llama-3.1-405b-instruct"),
    );
    expect(fetchFn).toHaveBeenCalledTimes(1);

    // Cached hit within TTL does not call fetch again
    const second = await fetchNvidiaChatModelIds("test-key", { fetchFn, now: 2_000 });
    expect(second).toEqual(first);
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });

  it("degrades gracefully when /v1/models fails or throws", async () => {
    const failingFetch = vi
      .fn()
      .mockRejectedValue(new Error("network down")) as unknown as typeof fetch;
    const ids = await fetchNvidiaChatModelIds("test-key", { fetchFn: failingFetch });
    expect(ids).toEqual([]);
  });

  it("puts retired models (404/410) on 24h cooldown and clears on success", () => {
    const id = "nvidia:meta/old-retired-model";
    recordModelFailure(id, { status: 404, reason: "Not Found" });
    expect(isModelOnCooldown(id)).toBe(true);
    const state = getModelHealth(id);
    expect(state?.cooldownUntil).toBeGreaterThan(Date.now() + RETIRED_COOLDOWN_MS - 5_000);

    recordModelSuccess(id, 420);
    expect(isModelOnCooldown(id)).toBe(false);
    expect(getModelHealth(id)?.failCount).toBe(0);
    expect(getModelHealth(id)?.avgLatencyMs).toBe(420);
  });

  it("orders healthy models first and falls back to earliest-expiring when all cooled down", () => {
    const a = "nvidia:a";
    const b = "nvidia:b";
    const c = "nvidia:c";

    recordModelFailure(a, { status: 429 });
    expect(orderIdsByHealth([a, b, c])).toEqual([b, c]);

    recordModelFailure(b, { status: 404 }); // 24h
    recordModelFailure(c, { status: 500 }); // 10m
    const lastResort = orderIdsByHealth([a, b, c]);
    expect(lastResort).toHaveLength(3);
    // b (24h retired) must be last
    expect(lastResort[lastResort.length - 1]).toBe(b);
  });

  it("buildDynamicCandidateChain merges discovered fast models and skips cooled-down curated ones", async () => {
    const defaultId = getDefaultModel().id;
    recordModelFailure(defaultId, { status: 404, reason: "retired" });

    const fetchFn = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        data: [
          { id: "meta/llama-3.3-70b-instruct" },
          { id: "qwen/qwen2.5-7b-instruct" },
          { id: "nvidia/nv-embed-v1" },
        ],
      }),
    }) as unknown as typeof fetch;

    const chain = await buildDynamicCandidateChain({
      fetchFn,
      forceRefresh: true,
    });

    const ids = chain.map((m) => m.id);
    expect(ids).not.toContain(defaultId); // cooled down
    expect(ids).toContain("nvidia:qwen/qwen2.5-7b-instruct");
    expect(ids).toContain("nvidia:meta/llama-3.3-70b-instruct");
    expect(ids).not.toContain("nvidia:nvidia/nv-embed-v1");
  });

  it("buildCandidateChain stays NVIDIA-only even with includeUnconfigured", () => {
    const chain = buildCandidateChain({ includeUnconfigured: true });
    expect(chain.length).toBeGreaterThan(0);
    expect(chain.every((m) => m.provider === "nvidia")).toBe(true);
  });
});
