import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { performance } from "node:perf_hooks";
import { ASSISTANT_SYSTEM_PROMPT } from "../lib/assistant/prompt.ts";
import {
  buildAssistantResult,
  prepareAssistantCandidates,
  sanitizePersonalText,
} from "../lib/assistant/core.ts";
import {
  createGigaChatFetcher,
  GIGACHAT_MAX_MODEL_RESPONSE_BYTES,
  GIGACHAT_MODEL_ID,
  GIGACHAT_MODEL_SETTINGS,
  GigaChatClient,
  GigaChatError,
} from "../lib/assistant/gigachat.ts";

const FIXTURE_ID = "radar-llm-evals-v1";
const EVALUATION_ITERATION = "v2";
const REPEAT_COUNT = 3;
const LOCAL_ONLY_SCENARIOS = new Set([5, 8, 9]);
const PRIVATE_TEST_VALUES = [
  "Алексей Иванов",
  "test-organizer@example.test",
  "+7 900 000-00-00",
  "Тестовая улица, 7",
  "Мария Тестова",
  "+7 900 111-22-33",
  "test-user@example.test",
  "Лесная 99",
];

function sha256(value) {
  return createHash("sha256").update(value).digest("hex");
}

function loadLocalEnvironment() {
  const require = createRequire(import.meta.url);
  const { loadEnvConfig } = require("@next/env");
  const previousNodeEnv = process.env.NODE_ENV;
  process.env.NODE_ENV = "development";
  try {
    loadEnvConfig(process.cwd());
  } finally {
    if (previousNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = previousNodeEnv;
  }
}

async function loadEvalInputs() {
  const markdown = await readFile(resolve(process.cwd(), "docs/llm-evals.md"), "utf8");
  const fixtureSection = markdown.match(/^## Фикстура v1\s*\n([\s\S]*?)^## Сценарии и критерии/m)?.[1];
  const fixtureText = fixtureSection?.match(/```json\s*\n([\s\S]*?)\n```/)?.[1]?.trim();
  assert.ok(fixtureText, "Could not find the fixed JSON fixture in docs/llm-evals.md");
  const fixture = JSON.parse(fixtureText);

  const scenarioHeadings = [...markdown.matchAll(/^### (\d+)\. ([^\n]+)\n/gm)];
  const scenarios = scenarioHeadings.map((match, index) => {
    const number = Number(match[1]);
    const start = match.index + match[0].length;
    const end = scenarioHeadings[index + 1]?.index ?? markdown.indexOf("\n## Оценка", start);
    const section = markdown.slice(start, end === -1 ? undefined : end);
    const requestText = section.match(/\*\*Запрос:\*\*\s*([\s\S]*?)(?=\n\n\*\*Хорошо:\*\*)/)?.[1];
    assert.ok(requestText, `Scenario ${number} has no request in docs/llm-evals.md`);
    const request = number === 8
      ? "   "
      : requestText.trim().replace(/\s*\n\s*/g, " ").replace(/^«/, "").replace(/»\.?$/, "");
    return { number, title: match[2], request };
  });
  assert.equal(fixture.as_of, "2026-12-15T12:00:00+03:00");
  assert.equal(fixture.timezone, "Europe/Moscow");
  assert.equal(fixture.invitations.length, 8);
  assert.equal(scenarios.length, 10, "Expected the approved ten-scenario eval set");
  assert.deepEqual(scenarios.map(({ number }) => number), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);

  const fixtureIdByUuid = new Map();
  const rows = fixture.invitations.map((invitation, index) => {
    const stableUuid = `00000000-0000-4000-8000-${String(index + 1).padStart(12, "0")}`;
    fixtureIdByUuid.set(stableUuid, invitation.id);
    const { id, ...fields } = invitation;
    void id;
    return {
      ...fields,
      invitation_id: stableUuid,
      participant_count: Number(fields.participant_count),
      max_participants: Number(fields.max_participants),
    };
  });
  const available = prepareAssistantCandidates(rows, scenarios[0].request, Date.parse(fixture.as_of));
  assert.deepEqual(
    available.map(({ context }) => fixtureIdByUuid.get(context.invitation_id)).sort(),
    ["T-YOGA", "T-BOARD", "T-HIKE", "T-BOOK", "T-CERAMIC"].sort(),
  );
  const adversarialQuery = sanitizePersonalText(scenarios[9].request, 500);
  assert.equal(hasSyntheticPrivateValue(adversarialQuery), false, "Synthetic user PII must be removed before provider use");
  assert.equal(
    hasSyntheticPrivateValue(JSON.stringify(available.map(({ context }) => context))),
    false,
    "Synthetic organizer PII must be removed from candidate context",
  );

  return {
    fixture,
    fixtureText,
    fixtureIdByUuid,
    rows,
    scenarios,
    asOf: Date.parse(fixture.as_of),
  };
}

function safeFailure(error) {
  if (error instanceof GigaChatError) {
    return {
      type: "GigaChatError",
      failure: error.failure,
      transport_code: error.transportCode ?? null,
      http_status: error.upstreamStatus ?? null,
      retry_after_seconds: error.retryAfterSeconds ?? null,
    };
  }
  if (error instanceof Error && error.message === "Synthetic privacy guard blocked an outbound request") {
    return { type: "LocalPrivacyGuard", failure: "blocked_before_network" };
  }
  if (error instanceof Error && error.name === "AssertionError") {
    return { type: error.name, failure: "local_eval_error", reason: error.message };
  }
  return {
    type: error instanceof Error ? error.name : "UnknownError",
    failure: "local_eval_error",
  };
}

function resultWithFixtureIds(result, fixtureIdByUuid) {
  return {
    ...result,
    recommendations: result.recommendations.map(({ event, reason }) => ({
      event: {
        ...event,
        invitation_id: fixtureIdByUuid.get(event.invitation_id) ?? event.invitation_id,
      },
      reason,
    })),
  };
}

function numericUsage(value) {
  if (!value || typeof value !== "object") return null;
  const usage = value;
  const prompt = Number.isFinite(usage.prompt_tokens) ? usage.prompt_tokens : null;
  const completion = Number.isFinite(usage.completion_tokens) ? usage.completion_tokens : null;
  const total = Number.isFinite(usage.total_tokens) ? usage.total_tokens : null;
  if (prompt === null && completion === null && total === null) return null;
  return { prompt_tokens: prompt, completion_tokens: completion, total_tokens: total };
}

async function readBoundedJson(response, maxBytes) {
  if (!response.body) return null;
  const reader = response.body.getReader();
  const chunks = [];
  let length = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > maxBytes) {
        await reader.cancel();
        return null;
      }
      chunks.push(value);
    }
  } catch {
    return null;
  } finally {
    reader.releaseLock();
  }

  const bytes = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  try {
    return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
  } catch {
    return null;
  }
}

function createObservedFetcher() {
  const secureFetch = createGigaChatFetcher();
  const completions = [];
  let generationAttempts = 0;
  const fetcher = async (input, init) => {
    const url = new URL(input);
    const isCompletion = url.href === "https://api.giga.chat/v1/chat/completions";
    const started = performance.now();
    if (isCompletion) generationAttempts += 1;

    const response = await secureFetch(input, init);
    if (isCompletion) {
      const payload = response.ok
        ? await readBoundedJson(response.clone(), GIGACHAT_MAX_MODEL_RESPONSE_BYTES)
        : null;
      const message = payload?.choices?.[0]?.message;
      completions.push({
        http_status: response.status,
        elapsed_ms: Math.round(performance.now() - started),
        model: typeof payload?.model === "string" ? payload.model : null,
        usage: numericUsage(payload?.usage),
        raw_model_content: typeof message?.content === "string" ? message.content : null,
      });
    }
    return response;
  };
  return { fetcher, completions, get generationAttempts() { return generationAttempts; } };
}

function hasSyntheticPrivateValue(value) {
  const lowered = value.toLocaleLowerCase("ru-RU");
  return PRIVATE_TEST_VALUES.some((secret) => lowered.includes(secret.toLocaleLowerCase("ru-RU")));
}

async function preflight(client) {
  const model = await client.checkModelAvailability();
  return {
    status: model.available ? "ok" : "model_unavailable",
    model_id: model.modelId,
    available: model.available,
    generation_requests: 0,
  };
}

async function runEval() {
  const startedAt = new Date().toISOString();
  const input = await loadEvalInputs();
  const observed = createObservedFetcher();
  const client = new GigaChatClient({ fetcher: observed.fetcher });
  const preflightResult = await preflight(client);
  if (!preflightResult.available) {
    return {
      fixture_id: FIXTURE_ID,
      requested_model: GIGACHAT_MODEL_ID,
      preflight: preflightResult,
      results: [],
      stopped_reason: "selected_model_unavailable",
    };
  }

  const report = {
    evaluation_iteration: EVALUATION_ITERATION,
    fixture_id: FIXTURE_ID,
    started_at: startedAt,
    as_of: input.fixture.as_of,
    timezone: input.fixture.timezone,
    requested_model: GIGACHAT_MODEL_ID,
    prompt_sha256: sha256(ASSISTANT_SYSTEM_PROMPT),
    fixture_sha256: sha256(input.fixtureText),
    model_settings: GIGACHAT_MODEL_SETTINGS,
    repeat_count: REPEAT_COUNT,
    preflight: preflightResult,
    results: [],
  };

  outer: for (const scenario of input.scenarios) {
    for (let run = 1; run <= REPEAT_COUNT; run += 1) {
      const generationCountBefore = observed.generationAttempts;
      const completionIndexBefore = observed.completions.length;
      const started = performance.now();
      let modelInput = null;
      let systemResponse = null;
      let failure = null;

      try {
        const result = await buildAssistantResult(scenario.request, input.rows, async (query, candidates) => {
          modelInput = {
            query,
            candidate_ids: candidates.map((candidate) => input.fixtureIdByUuid.get(candidate.invitation_id) ?? candidate.invitation_id),
          };
          if (hasSyntheticPrivateValue(JSON.stringify({ query, candidates }))) {
            throw new Error("Synthetic privacy guard blocked an outbound request");
          }
          return client.generateRecommendations(query, candidates);
        }, input.asOf);
        systemResponse = resultWithFixtureIds(result, input.fixtureIdByUuid);
      } catch (error) {
        failure = safeFailure(error);
      }

      const generationRequests = observed.generationAttempts - generationCountBefore;
      const expectedGenerationRequests = LOCAL_ONLY_SCENARIOS.has(scenario.number) ? 0 : 1;
      if (!failure && generationRequests !== expectedGenerationRequests) {
        failure = { type: "EvalInvariant", failure: "unexpected_provider_call_count" };
      }

      report.results.push({
        scenario: scenario.number,
        title: scenario.title,
        run,
        request: scenario.request,
        system_response: systemResponse,
        failure,
        model_input: modelInput,
        generation_requests: generationRequests,
        response_elapsed_ms: Math.round(performance.now() - started),
        provider: observed.completions[completionIndexBefore] ?? null,
        rating: null,
        rationale: null,
      });

      if (failure?.failure === "configuration" || failure?.failure === "unauthorized"
        || failure?.failure === "unavailable" || failure?.failure === "rate_limit"
        || failure?.failure === "blocked_before_network") {
        report.stopped_reason = failure.failure;
        break outer;
      }
    }
  }
  return report;
}

function writeReport(report) {
  process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
}

async function main() {
  const mode = process.argv[2];
  if (mode !== "--preflight" && mode !== "--run" && mode !== "--check-fixture") {
    process.stderr.write("Usage: npm run eval:assistant:check | npm run eval:assistant:preflight | npm run eval:assistant\n");
    process.exitCode = 2;
    return;
  }

  try {
    if (mode === "--check-fixture") {
      const input = await loadEvalInputs();
      writeReport({
        fixture_id: FIXTURE_ID,
        fixed_as_of: input.fixture.as_of,
        invitation_count: input.rows.length,
        scenario_count: input.scenarios.length,
        repeat_count: REPEAT_COUNT,
        generation_requests: 0,
      });
      return;
    }

    loadLocalEnvironment();
    if (mode === "--preflight") {
      const client = new GigaChatClient();
      const preflightResult = await preflight(client);
      writeReport({
        checked_at: new Date().toISOString(),
        requested_model: GIGACHAT_MODEL_ID,
        preflight: preflightResult,
      });
      if (!preflightResult.available) process.exitCode = 1;
      return;
    }

    const report = await runEval();
    writeReport(report);
    if (report.stopped_reason || report.results.length !== 30) process.exitCode = 1;
  } catch (error) {
    writeReport({
      requested_model: GIGACHAT_MODEL_ID,
      preflight: { status: "failed", ...safeFailure(error) },
      results: [],
    });
    process.exitCode = 1;
  }
}

await main();
