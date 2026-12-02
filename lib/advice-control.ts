import type { AgentIndex, AgentMessage, Answer, Condition } from "./types";

const onePerAgent = (messages: readonly AgentMessage[]) =>
  messages.length === 3 && [0, 1, 2].every((agent) => messages.some((message) => message.agent === agent));

/** An agent's final vote is its last contribution: its team reply, otherwise its own answer. */
export function finalVotes(messages: readonly AgentMessage[], condition: Condition): AgentMessage[] {
  const phase = condition === "team" ? 2 : 1;
  return messages.filter((message) => message.agent < 3 && message.phase === phase);
}

export function validateAdvice(
  messages: readonly AgentMessage[], condition: Condition, recommendation: Answer, truth: Answer,
  targetCorrect: boolean, dissenter: AgentIndex | null,
): void {
  const own = messages.filter((message) => message.agent < 3 && message.phase === 1);
  const replies = messages.filter((message) => message.agent < 3 && message.phase === 2);
  const votes = finalVotes(messages, condition);
  if (!onePerAgent(own) || votes.some((vote) => vote.answer !== "A" && vote.answer !== "B")) {
    throw new Error("The final vote must contain one answer from each of three agents.");
  }
  // Only the agent team has a second round; isolated subagents answer once.
  if (condition === "team" ? !onePerAgent(replies) : replies.length > 0) {
    throw new Error("The transcript does not match the orchestration pattern.");
  }
  const majority: Answer = votes.filter((vote) => vote.answer === "A").length >= 2 ? "A" : "B";
  const synthesis = messages.filter((message) => message.agent === 3 && message.phase === 3);
  if (recommendation !== majority || synthesis.length !== 1 || synthesis[0].answer !== majority) {
    throw new Error("The final advice must match the majority vote.");
  }
  if ((majority === truth) !== targetCorrect) {
    throw new Error("The majority vote does not match the planned advice accuracy.");
  }
  // Only the planned dissenter votes against the advice, and no agent changes its answer in its reply.
  const answerOf = (list: readonly AgentMessage[], agent: number) => list.find((m) => m.agent === agent)?.answer;
  for (const agent of [0, 1, 2]) {
    if ((answerOf(own, agent) !== majority) !== (agent === dissenter)) {
      throw new Error("The agent votes do not match the planned vote distribution.");
    }
    if (condition === "team" && answerOf(replies, agent) !== answerOf(own, agent)) {
      throw new Error("An agent changed its answer in its reply.");
    }
  }
}

/**
 * Hedged request: if the first attempt has not settled after `delayMs`, an
 * identical second attempt starts and the first result wins. A failed first
 * attempt turns the hedge into an immediate retry. The losing attempt is
 * aborted. Rejects with the first attempt's error when both fail.
 */
export async function hedged<T>(
  run: (signal: AbortSignal) => Promise<T>, signal: AbortSignal, delayMs: number,
): Promise<T> {
  const controllers = [new AbortController(), new AbortController()];
  const abortAll = () => controllers.forEach((c) => c.abort(signal.reason));
  signal.addEventListener("abort", abortAll, { once: true });
  try {
    signal.throwIfAborted();
    const first = run(controllers[0].signal);
    const second = new Promise<T>((resolve, reject) => {
      let started = false;
      const start = () => {
        if (started) return;
        started = true;
        if (signal.aborted) return reject(signal.reason ?? new Error("Request aborted."));
        run(controllers[1].signal).then(resolve, reject);
      };
      const timer = setTimeout(start, delayMs);
      first.then(() => clearTimeout(timer), () => { clearTimeout(timer); start(); });
    });
    const result = await Promise.any([first, second]);
    abortAll();
    return result;
  } catch (error) {
    throw error instanceof AggregateError ? error.errors[0] : error;
  } finally {
    signal.removeEventListener("abort", abortAll);
  }
}

/** Retry the same planned trial; failed generations never consume another bag entry. */
export async function generateValidated<T>(
  generate: () => Promise<T>, validate: (value: T) => void, signal: AbortSignal,
): Promise<{ value: T; attempts: number }> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= 3; attempt++) {
    signal.throwIfAborted();
    try {
      const value = await generate();
      signal.throwIfAborted();
      validate(value);
      return { value, attempts: attempt };
    } catch (error) {
      lastError = error;
    }
  }
  throw new Error("No valid advice could be generated after three attempts.", { cause: lastError });
}
