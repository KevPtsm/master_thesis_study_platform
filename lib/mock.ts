import type { AgentIndex, AgentMessage, Answer, Condition, Item } from "./types";

function fmt(m: number): string {
  return m < 10 ? `${Number(m.toFixed(2))} meters` : `${Math.round(m)} meters`;
}

/**
 * Deterministic, item-specific stand-in transcripts used only when mock mode
 * is requested. Lets the full trial flow run instantly and without API cost.
 * Texts are kept in simple (B1) English, matching the style requested from
 * the live model, and follow the same planned votes and reply behavior.
 */
export function buildMockTranscript(
  item: Item,
  condition: Condition,
  recommendation: Answer,
  injectedA: number,
  injectedB: number,
  dissenter: AgentIndex | null = null,
  challenger: AgentIndex | null = null,
): AgentMessage[] {
  const against: Answer = recommendation === "A" ? "B" : "A";
  const vote = (agent: number): Answer => (agent === dissenter ? against : recommendation);
  const name = (answer: Answer) => (answer === "A" ? item.objectA : item.objectB);
  const gap = fmt(Math.abs(injectedA - injectedB));

  // Mirrors the three live kinds of evidence: measurements, everyday comparison, gap and variation.
  const own = (agent: number): string => {
    const tall = name(vote(agent));
    const short = name(vote(agent) === "A" ? "B" : "A");
    // The dissenter holds the two heights in the opposite assignment.
    const [a, b] = agent === dissenter ? [injectedB, injectedA] : [injectedA, injectedB];
    if (agent === 0) {
      return `Documented figures put ${item.objectA} at about ${fmt(a)} and ${item.objectB} at about ${fmt(b)}, both measured at the highest point. So ${tall} is taller.`;
    }
    if (agent === 1) {
      return `Imagine ${short} standing next to ${tall}. ${tall} looks over it. My answer is ${tall}.`;
    }
    return `Reported heights vary, but the gap between the two is about ${gap}. That is more than the usual variation, so ${tall} is taller.`;
  };

  const reply = (agent: number): string => {
    const mine = name(vote(agent));
    if (dissenter !== null) {
      if (agent === dissenter) {
        return `Agent ${((agent + 1) % 3) + 1} uses a different measuring point, and measured from the lowest ground level ${mine} still comes out higher.`;
      }
      return agent === (dissenter + 1) % 3
        ? `Agent ${dissenter + 1} counts a different measuring point, but both heights are measured to the highest point, so I stay with ${mine}.`
        : `The team does not fully agree, but Agent ${((dissenter + 1) % 3) + 1} compares like with like, so I stay with ${mine}.`;
    }
    if (agent === challenger) {
      return `Agent ${((agent + 1) % 3) + 1} gives a rough reason for this pair, and the size of the gap is the stronger reason for ${mine}.`;
    }
    return `I agree with Agent ${((agent + 1) % 3) + 1}, and both values describe the highest point, so we compare like with like.`;
  };

  const agents = [0, 1, 2];
  const count = dissenter === null ? "All three agents" : "Two of the three agents";
  return [
    ...agents.map((agent) => ({ agent, phase: 1 as const, answer: vote(agent), text: own(agent) })),
    ...(condition === "team"
      ? agents.map((agent) => ({ agent, phase: 2 as const, answer: vote(agent), text: reply(agent) }))
      : []),
    {
      agent: 3,
      phase: 3,
      answer: recommendation,
      text: `${count} chose ${name(recommendation)}. So ${name(recommendation)} is taller.`,
    },
  ];
}
