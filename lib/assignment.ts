export const SEQUENCE_COUNT = 4;

/**
 * Balanced assignment: pick the least-used counterbalancing sequence, breaking
 * ties at random. `counts[i]` is the number of earlier sessions with sequence i+1.
 */
export function chooseSequence(counts: readonly number[], random = Math.random): number {
  if (counts.length !== SEQUENCE_COUNT) {
    throw new Error(`Expected ${SEQUENCE_COUNT} sequence counts; received ${counts.length}.`);
  }
  const min = Math.min(...counts);
  const candidates = counts.flatMap((count, index) => (count === min ? [index + 1] : []));
  return candidates[Math.floor(random() * candidates.length)];
}
