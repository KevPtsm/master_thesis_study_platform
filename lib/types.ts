export type Condition = "subagents" | "team";
export type Answer = "A" | "B";
export type AgentIndex = 0 | 1 | 2;
export type ConfidenceRating = 1 | 2 | 3 | 4 | 5 | 6 | 7;

export interface Item {
  id: string;
  objectA: string;
  objectB: string;
  /** Approximate real-world height in meters (ground truth basis). */
  heightA: number;
  heightB: number;
  /** Which object is actually taller. */
  truth: Answer;
  set: "A" | "B";
}

export interface AgentMessage {
  /** 0..2 = contributing agents, 3 = synthesizer. */
  agent: number;
  /** 1 = own answer, 2 = reply to the team (agent team only), 3 = synthesis. */
  phase: 1 | 2 | 3;
  /** Explicit position; the last one per agent counts in the majority vote. */
  answer: Answer;
  /** Short rationale shown alongside the agent's position. */
  text: string;
}

export interface OrchestrationResult {
  condition: Condition;
  messages: AgentMessage[];
  recommendation: Answer;
  targetCorrect: boolean;
  dissenter: AgentIndex | null;
  challenger: AgentIndex | null;
  model: string;
  /** True when the transcript was produced by the built-in mock generator. */
  mock: boolean;
  generationAttempts: number;
  durationMs: number;
}

/** One click on an agent's details toggle. */
export interface DetailEvent {
  agent: AgentIndex;
  open: boolean;
  at: number;
}

export interface TrialRecord {
  sessionId: string | null;
  position: number;
  block: 1 | 2;
  condition: Condition;
  itemId: string;
  objectA: string;
  objectB: string;
  groundTruth: Answer;
  targetCorrect: boolean;
  /** Planned agent voting against the advice; null on unanimous trials. */
  dissenter: AgentIndex | null;
  /** Planned agent questioning a teammate's reasoning in a unanimous team discussion. */
  challenger: AgentIndex | null;
  recommendation: Answer;
  initialAnswer: Answer;
  finalAnswer: Answer;
  transcript: AgentMessage[];
  model: string;
  mock: boolean;
  timings: Record<string, number>;
  /** Every opening and closing of an agent's details during the trial, in order. */
  detailEvents: DetailEvent[];
}

/** An attention check; it is passed when the answer before the advice is correct. */
export interface AttentionCheckRecord {
  sessionId: string | null;
  block: 1 | 2;
  condition: Condition;
  /** Main trials of the block completed before the check. */
  afterTrial: number;
  itemId: string;
  objectA: string;
  objectB: string;
  groundTruth: Answer;
  recommendation: Answer;
  initialAnswer: Answer;
  finalAnswer: Answer;
  transcript: AgentMessage[];
  model: string;
  mock: boolean;
  timings: Record<string, number>;
  detailEvents: DetailEvent[];
}

export interface BlockRatingRecord {
  sessionId: string | null;
  block: 1 | 2;
  condition: Condition;
  finalDecisionConfidence: ConfidenceRating;
}

export type StudyEndStatus = "completed" | "screened-out";
