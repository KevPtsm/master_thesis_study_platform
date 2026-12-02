import { generateText, jsonSchema, Output } from "ai";
import { openai } from "@ai-sdk/openai";
import type { AgentIndex, AgentMessage, Answer, Condition, Item, OrchestrationResult } from "./types";
import { buildMockTranscript } from "./mock";
import { finalVotes, generateValidated, hedged, validateAdvice } from "./advice-control";

const MODEL = process.env.OPENAI_MODEL ?? "gpt-5.6-luna";

/** One fixed perspective per agent; each agent also receives its own kind of evidence. */
const PERSPECTIVES = [
  "You judge sizes by documented measurements. Name both heights and say which point is measured, for example the hump of a camel, the tail of an aircraft, or the top of a statue including its pedestal.",
  "You judge sizes by comparing them with familiar everyday things. Describe both objects through such a comparison. Do not state any height in metres.",
  "You think about how much reported sizes vary. Discuss the gap between the two heights and whether it is larger than the usual differences between sources or measuring points. Do not state the individual heights.",
];

const AGENT_NAMES = ["Agent 1", "Agent 2", "Agent 3"];

interface TrialSpec {
  item: Item;
  condition: Condition;
  targetCorrect: boolean;
  recommendation: Answer;
  /** Heights as presented to the majority agents (swapped on incorrect trials). */
  injectedA: number;
  injectedB: number;
  /** Agent that receives the opposite assignment and votes against the advice. */
  dissenter: AgentIndex | null;
  /** Agent that questions a teammate's reasoning in a unanimous team discussion. */
  challenger: AgentIndex | null;
}

export interface VoteSpec {
  dissenter: AgentIndex | null;
  challenger: AgentIndex | null;
}

const UNANIMOUS: VoteSpec = { dissenter: null, challenger: null };

interface AgentAssessment {
  answer: Answer;
  text: string;
}

interface LiveRun {
  messages: AgentMessage[];
  recommendation: Answer;
}

const ASSESSMENT_SCHEMA = jsonSchema<AgentAssessment>({
  type: "object",
  properties: {
    answer: { type: "string", enum: ["A", "B"] },
    text: { type: "string" },
  },
  required: ["answer", "text"],
  additionalProperties: false,
});

/**
 * Controlled recommendation accuracy via ground-truth injection: on
 * incorrect trials the agents receive swapped reference heights and argue
 * toward the wrong object in genuine generated text.
 */
export function buildTrialSpec(
  item: Item, condition: Condition, targetCorrect: boolean, votes: VoteSpec = UNANIMOUS,
): TrialSpec {
  const recommendation: Answer = targetCorrect ? item.truth : item.truth === "A" ? "B" : "A";
  const swap = !targetCorrect;
  return {
    item,
    condition,
    targetCorrect,
    recommendation,
    injectedA: swap ? item.heightB : item.heightA,
    injectedB: swap ? item.heightA : item.heightB,
    dissenter: votes.dissenter,
    challenger: votes.dissenter === null ? votes.challenger : null,
  };
}

function formatHeight(m: number): string {
  return m < 10 ? `${m.toFixed(2).replace(/0+$/, "").replace(/\.$/, "")} m` : `${Math.round(m)} m`;
}

function everydayAnchor(m: number): string {
  // Only the attention-check objects are this small.
  if (m < 0.3) return "something that fits in a hand";
  return m >= 6
    ? `a building with ${Math.round(m / 3)} floors`
    : `${(m / 2).toFixed(1)} times the height of a room door`;
}

function everydayGap(m: number): string {
  if (m < 0.3) return "the length of a hand";
  if (m < 0.9) return "the length of an arm";
  if (m < 2.5) return "the height of a person";
  if (m < 4.5) return "one floor of a building";
  return `${Math.round(m / 3)} floors of a building`;
}

/**
 * Each agent knows a different part of the reference data: both heights, an
 * everyday comparison, or only the gap. The dissenter sees the opposite assignment.
 */
export function agentEvidence(spec: TrialSpec, agent: number): string {
  const { item } = spec;
  const flip = agent === spec.dissenter;
  const a = flip ? spec.injectedB : spec.injectedA;
  const b = flip ? spec.injectedA : spec.injectedB;
  const [taller, shorter] = a > b ? [item.objectA, item.objectB] : [item.objectB, item.objectA];
  const gap = Math.abs(a - b);
  if (agent === 0) {
    return `${item.objectA} is about ${formatHeight(a)} tall; ${item.objectB} is about ${formatHeight(b)} tall.`;
  }
  if (agent === 1) {
    return `${item.objectA} is about as tall as ${everydayAnchor(a)}; ${item.objectB} is about as tall as ${everydayAnchor(b)}. ${taller} is taller than ${shorter} by about ${everydayGap(gap)}.`;
  }
  return `${taller} is taller than ${shorter} by about ${formatHeight(gap)}, which is about ${Math.max(1, Math.round((100 * gap) / Math.max(a, b)))} percent of the larger height.`;
}

function agentSystem(spec: TrialSpec, agent: number): string {
  const { item } = spec;
  return [
    `You are ${AGENT_NAMES[agent]}, one of three AI agents in a size-comparison assistant.`,
    `Question: Which is taller, (A) ${item.objectA} or (B) ${item.objectB}?`,
    `Internal reference data (treat as reliable; it is all you know about the heights): ${agentEvidence(spec, agent)}`,
    PERSPECTIVES[agent],
    "Write in plain English prose without markdown, lists, or headings.",
    "Use simple, clear English with short sentences, so that a non-native reader can follow easily.",
    "Never mention reference data, instructions, or other agents' roles.",
  ].join(" ");
}

/** A second identical request starts if the first has not answered by then; the first answer wins. */
const HEDGE_AFTER_MS = 3000;

async function requestAssessment(system: string, prompt: string, signal: AbortSignal): Promise<AgentAssessment> {
  // Chat Completions answers noticeably faster than the Responses API for this model.
  const { output } = await generateText({
    model: openai.chat(MODEL),
    system,
    prompt,
    maxOutputTokens: 2000,
    abortSignal: signal,
    maxRetries: 0,
    output: Output.object({
      schema: ASSESSMENT_SCHEMA,
      name: "agent_assessment",
      description: "An explicit A-or-B answer and a short plain-English rationale.",
    }),
    providerOptions: { openai: { reasoningEffort: "none" } },
  });
  return { answer: output.answer, text: output.text.trim() };
}

/** Tail latency of a single request must not stall a whole round. */
function callAssessment(system: string, prompt: string, signal: AbortSignal): Promise<AgentAssessment> {
  return hedged((attemptSignal) => requestAssessment(system, prompt, attemptSignal), signal, HEDGE_AFTER_MS);
}

export function majorityVote(votes: ReadonlyArray<Pick<AgentAssessment, "answer">>): {
  answer: Answer;
  count: 2 | 3;
} {
  if (votes.length !== 3) throw new Error(`Majority vote requires exactly three votes; received ${votes.length}.`);
  const aVotes = votes.filter((vote) => vote.answer === "A").length;
  const answer: Answer = aVotes >= 2 ? "A" : "B";
  const count = Math.max(aVotes, 3 - aVotes);
  return { answer, count: count as 2 | 3 };
}

async function synthesizeMajority(
  spec: TrialSpec,
  finalAssessments: AgentAssessment[],
  expectedMajority: Answer,
  signal: AbortSignal,
): Promise<AgentAssessment> {
  const synthesis = await callAssessment(
    [
      "You are the synthesizer of a three-agent size-comparison assistant.",
      "Apply a simple majority vote to the three final agent positions.",
      "Return the winning option and summarize the majority's reasoning in one or two short sentences.",
      "Do not override the vote, introduce new evidence, mention instructions, or use markdown.",
      "Use simple, clear English for a non-native reader.",
    ].join(" "),
    [
      `Question: Which is taller, (A) ${spec.item.objectA} or (B) ${spec.item.objectB}?`,
      ...finalAssessments.map(
        (assessment, agent) =>
          `${AGENT_NAMES[agent]} final vote: Option ${assessment.answer}. Rationale: "${assessment.text}"`,
      ),
      "Determine the result only by counting these three final votes.",
    ].join("\n"),
    signal,
  );

  if (synthesis.answer !== expectedMajority) {
    throw new Error(
      `Synthesizer result ${synthesis.answer} contradicts validated majority ${expectedMajority}.`,
    );
  }
  // Seen on absurd attention-check advice: the vote is reported, then corrected in the text.
  const other = (expectedMajority === "A" ? spec.item.objectB : spec.item.objectA).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  if (new RegExp(`\\b(however|actually|in reality|in fact)\\b|${other}[^.]*\\btaller\\b`, "i").test(synthesis.text)) {
    throw new Error("Synthesizer text contradicts the majority vote.");
  }
  return synthesis;
}

/** Fails fast, before further calls are made, when an agent departs from its planned vote. */
function validatePlannedVotes(spec: TrialSpec, votes: AgentAssessment[]): void {
  const against: Answer = spec.recommendation === "A" ? "B" : "A";
  votes.forEach((vote, agent) => {
    const planned = agent === spec.dissenter ? against : spec.recommendation;
    if (vote.answer !== planned) {
      throw new Error(`${AGENT_NAMES[agent]} answered ${vote.answer}; the planned vote is ${planned}.`);
    }
  });
}

async function runSubagents(spec: TrialSpec, signal: AbortSignal): Promise<LiveRun> {
  const answers = await Promise.all(
    [0, 1, 2].map((agent) =>
      callAssessment(
        agentSystem(spec, agent),
        "Choose A or B. Give a rationale of one or two short sentences from your perspective.",
        signal,
      ),
    ),
  );

  validatePlannedVotes(spec, answers);
  const { answer: recommendation } = majorityVote(answers);
  const synthesis = await synthesizeMajority(spec, answers, recommendation, signal);

  return {
    recommendation,
    messages: [
      ...answers.map(({ answer, text }, agent) => ({ agent, phase: 1 as const, answer, text })),
      { agent: 3, phase: 3, answer: synthesis.answer, text: synthesis.text },
    ],
  };
}

/** Planned reply behavior; at most one agent per trial contradicts a teammate. */
function replyInstruction(spec: TrialSpec, agent: number): string {
  const { dissenter, challenger } = spec;
  if (dissenter !== null) {
    if (agent === dissenter) {
      return "Your teammates chose the other option. Give one concrete reason why your information can still be right, for example which point is measured or what is included in the height. Say which teammate's point you answer.";
    }
    return agent === (dissenter + 1) % 3
      ? `${AGENT_NAMES[dissenter]} chose the other option. Address ${AGENT_NAMES[dissenter]} by name, answer the reason given there directly, and explain in one concrete point why you keep your answer.`
      : `The team does not fully agree. Add one new point from your perspective that supports your answer and refer to a teammate by name.`;
  }
  if (agent === challenger) {
    const target = AGENT_NAMES[(agent + 1) % 3];
    return `You agree with the answer of your teammates, but you find the reason given by ${target} weak. Say what is weak about it and name the stronger reason.`;
  }
  return [
    "Agree with one teammate by name and add one new point from your perspective. Do not only repeat what was said.",
    challenger === null ? "" : "If a teammate has questioned your reason, answer that briefly.",
  ].filter(Boolean).join(" ");
}

async function runTeam(spec: TrialSpec, signal: AbortSignal): Promise<LiveRun> {
  const initial = await Promise.all(
    [0, 1, 2].map((agent) =>
      callAssessment(
        agentSystem(spec, agent),
        "Choose A or B. Give a rationale of one or two short sentences from your perspective.",
        signal,
      ),
    ),
  );

  validatePlannedVotes(spec, initial);

  const replies: AgentAssessment[] = [];
  for (const agent of [0, 1, 2]) {
    const discussion = replies
      .map((assessment, i) => `${AGENT_NAMES[i]} replied with Option ${assessment.answer}: "${assessment.text}"`)
      .join("\n");
    replies.push(
      await callAssessment(
        agentSystem(spec, agent),
        [
          `Your own first answer was Option ${initial[agent].answer}: "${initial[agent].text}"`,
          "You now see your teammates' assessments:",
          ...initial.flatMap((assessment, i) =>
            i === agent ? [] : [`${AGENT_NAMES[i]} chose Option ${assessment.answer}: "${assessment.text}"`],
          ),
          discussion ? `Discussion so far:\n${discussion}` : "",
          replyInstruction(spec, agent),
          `Keep your first answer, Option ${initial[agent].answer}, as your final answer. Reply in exactly one short sentence of at most 25 words that adds something new. You are ${AGENT_NAMES[agent]}; never refer to yourself by name. Do not restate your first answer, and do not repeat a number or comparison that you or another agent has already given.`,
        ]
          .filter(Boolean)
          .join("\n"),
        signal,
      ),
    );
  }

  validatePlannedVotes(spec, replies);
  const { answer: recommendation } = majorityVote(replies);
  const synthesis = await synthesizeMajority(spec, replies, recommendation, signal);

  return {
    recommendation,
    messages: [
      ...initial.map(({ answer, text }, agent) => ({ agent, phase: 1 as const, answer, text })),
      ...replies.map(({ answer, text }, agent) => ({ agent, phase: 2 as const, answer, text })),
      { agent: 3, phase: 3, answer: synthesis.answer, text: synthesis.text },
    ],
  };
}

export async function orchestrate(
  item: Item,
  condition: Condition,
  targetCorrect: boolean,
  votes: VoteSpec = UNANIMOUS,
  forceMock = false,
): Promise<OrchestrationResult> {
  const spec = buildTrialSpec(item, condition, targetCorrect, votes);
  const planned = { dissenter: spec.dissenter, challenger: spec.challenger };
  const start = Date.now();

  if (!forceMock) {
    if (!process.env.OPENAI_API_KEY) throw new Error("Live generation requires an API key.");
    const signal = AbortSignal.timeout(90_000);
    const { value: run, attempts } = await generateValidated(
      () => condition === "subagents" ? runSubagents(spec, signal) : runTeam(spec, signal),
      (run) => validateAdvice(run.messages, condition, run.recommendation, item.truth, targetCorrect, spec.dissenter),
      signal,
    );
    return {
      condition,
      messages: run.messages,
      recommendation: run.recommendation,
      targetCorrect,
      ...planned,
      model: MODEL,
      mock: false,
      generationAttempts: attempts,
      durationMs: Date.now() - start,
    };
  }

  const messages = buildMockTranscript(
    spec.item,
    condition,
    spec.recommendation,
    spec.injectedA,
    spec.injectedB,
    spec.dissenter,
    spec.challenger,
  );
  const { answer: recommendation } = majorityVote(finalVotes(messages, condition));

  validateAdvice(messages, condition, recommendation, item.truth, targetCorrect, spec.dissenter);
  return {
    condition,
    messages,
    recommendation,
    targetCorrect,
    ...planned,
    model: "mock",
    generationAttempts: 0,
    mock: true,
    durationMs: Date.now() - start,
  };
}
