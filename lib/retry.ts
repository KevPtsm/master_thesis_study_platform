/** An error that another attempt cannot fix, such as a rejected payload. */
export class PermanentError extends Error {}

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * Runs `attempt` until it succeeds, waiting the given delays between tries.
 * Permanent errors and the failure after the last delay are rethrown.
 */
export async function retry<T>(
  attempt: () => Promise<T>, delaysMs: readonly number[], wait: (ms: number) => Promise<void> = sleep,
): Promise<T> {
  for (let i = 0; ; i++) {
    try {
      return await attempt();
    } catch (error) {
      if (error instanceof PermanentError || i >= delaysMs.length) throw error;
      await wait(delaysMs[i]);
    }
  }
}
