/**
 * Development parameters (debug overlay, mock advice, forced sequence) reveal
 * information participants must not see. They are honored only when the
 * server runs with STUDY_DEV_PARAMS=1. The flag is read at request time and
 * passed to the client by the page components, so a build cannot bake it in.
 */
export function devParamsAllowed(): boolean {
  return process.env.STUDY_DEV_PARAMS === "1";
}

export interface DevParams {
  debug: boolean;
  mock: boolean;
  sequence: number | undefined;
}

export const DEV_PARAM_KEYS = ["debug", "mock", "seq"] as const;

export function readDevParams(params: URLSearchParams, allowed: boolean): DevParams {
  if (!allowed) return { debug: false, mock: false, sequence: undefined };
  const sequence = parseInt(params.get("seq") ?? "", 10);
  return {
    debug: params.get("debug") === "1",
    mock: params.get("mock") === "1",
    sequence: sequence >= 1 && sequence <= 4 ? sequence : undefined,
  };
}
