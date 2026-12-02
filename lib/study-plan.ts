import type { AgentIndex, Condition, Item } from "./types";

export const GROUPS_PER_BLOCK = 5;
export const TRIALS_PER_GROUP = 4;
export const TRIALS_PER_BLOCK = GROUPS_PER_BLOCK * TRIALS_PER_GROUP;
export const CORRECT_ADVICE_PER_BLOCK = 14;
/** Trials per block with a 2:1 vote, by advice accuracy; all other trials are unanimous. */
export const SPLIT_VOTES_PER_BLOCK = { correct: 4, incorrect: 2 };
/** Unanimous trials per block in which one agent questions a teammate's reasoning. */
export const CHALLENGES_PER_BLOCK = { correct: 3, incorrect: 1 };
/** Each block shows its attention check after this many main trials. */
export const ATTENTION_CHECK_AFTER = 8;

export interface VotePlan {
  /** Agent that votes against the planned advice; null on unanimous trials. */
  dissenter: AgentIndex | null;
  /** Agent that questions a teammate's reasoning while agreeing on the answer (agent team only). */
  challenger: AgentIndex | null;
}

export interface PlannedTrial extends VotePlan {
  item: Item;
  targetCorrect: boolean;
}

export interface PlannedBlock {
  condition: Condition;
  trials: PlannedTrial[];
  /** Shown after ATTENTION_CHECK_AFTER main trials; always receives incorrect advice. */
  attentionCheck: Item;
}

export interface Plan {
  sequence: number;
  conditionOrder: string;
  itemSetOrder: string;
  correctAdvicePerBlock: number;
  blocks: [PlannedBlock, PlannedBlock];
}

export function shuffle<T>(items: readonly T[], random = Math.random): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

/** One bag per block, drawn without replacement. No quota within four-trial groups. */
export function accuracyPlan(random = Math.random): boolean[] {
  return shuffle(
    Array.from({ length: TRIALS_PER_BLOCK }, (_, i) => i < CORRECT_ADVICE_PER_BLOCK),
    random,
  );
}

export function relativeGap(item: Item): number {
  return Math.abs(item.heightA - item.heightB) / Math.max(item.heightA, item.heightB);
}

/**
 * Split votes go to the closest pairs within each accuracy category, where a
 * dissenting agent is plausible. Dissenters and challengers rotate across agents.
 */
export function votePlan(items: readonly Item[], bag: readonly boolean[], random = Math.random): VotePlan[] {
  const plan: VotePlan[] = items.map(() => ({ dissenter: null, challenger: null }));
  const rotation = (count: number) =>
    shuffle(Array.from({ length: count }, (_, i) => (i % 3) as AgentIndex), random);
  const dissenters = rotation(SPLIT_VOTES_PER_BLOCK.correct + SPLIT_VOTES_PER_BLOCK.incorrect);
  const challengers = rotation(CHALLENGES_PER_BLOCK.correct + CHALLENGES_PER_BLOCK.incorrect);
  for (const category of ["correct", "incorrect"] as const) {
    const byGap = items
      .map((_, index) => index)
      .filter((index) => bag[index] === (category === "correct"))
      .sort((a, b) => relativeGap(items[a]) - relativeGap(items[b]));
    const splits = SPLIT_VOTES_PER_BLOCK[category];
    for (const index of byGap.slice(0, splits)) plan[index].dissenter = dissenters.pop()!;
    for (const index of shuffle(byGap.slice(splits), random).slice(0, CHALLENGES_PER_BLOCK[category])) {
      plan[index].challenger = challengers.pop()!;
    }
  }
  return plan;
}

export function buildPlan(
  items: readonly Item[], checks: readonly [Item, Item], forcedSequence?: number, random = Math.random,
): Plan {
  const sequence = Number.isInteger(forcedSequence) && forcedSequence! >= 1 && forcedSequence! <= 4
    ? forcedSequence!
    : 1 + Math.floor(random() * 4);
  const table: Array<[Condition, "A" | "B", Condition, "A" | "B"]> = [
    ["subagents", "A", "team", "B"],
    ["team", "A", "subagents", "B"],
    ["subagents", "B", "team", "A"],
    ["team", "B", "subagents", "A"],
  ];
  if (new Set([...items, ...checks].map((item) => item.id)).size !== items.length + checks.length) {
    throw new Error("The study item pool contains duplicate item IDs.");
  }
  for (const set of ["A", "B"] as const) {
    const count = items.filter((item) => item.set === set).length;
    if (count < TRIALS_PER_BLOCK) {
      throw new Error(`Item set ${set} contains ${count} items; ${TRIALS_PER_BLOCK} are required.`);
    }
  }
  const makeBlock = (condition: Condition, set: "A" | "B", attentionCheck: Item): PlannedBlock => {
    const selected = shuffle(items.filter((item) => item.set === set), random).slice(0, TRIALS_PER_BLOCK);
    const bag = accuracyPlan(random);
    const votes = votePlan(selected, bag, random);
    return {
      condition,
      trials: selected.map((item, i) => ({ item, targetCorrect: bag[i], ...votes[i] })),
      attentionCheck,
    };
  };
  const [c1, s1, c2, s2] = table[sequence - 1];
  return {
    sequence,
    conditionOrder: c1 === "subagents" ? "subagents-first" : "team-first",
    itemSetOrder: `${s1}${s2}`,
    correctAdvicePerBlock: CORRECT_ADVICE_PER_BLOCK,
    blocks: [makeBlock(c1, s1, checks[0]), makeBlock(c2, s2, checks[1])],
  };
}
