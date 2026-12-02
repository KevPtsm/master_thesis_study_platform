import { NextResponse } from "next/server";
import { getItem } from "@/lib/items";
import { orchestrate } from "@/lib/orchestration";
import { devParamsAllowed } from "@/lib/dev-params";
import type { AgentIndex } from "@/lib/types";

const agentOrNull = (value: unknown): value is AgentIndex | null | undefined =>
  value === undefined || value === null || value === 0 || value === 1 || value === 2;

export const maxDuration = 120;

export async function POST(req: Request) {
  let body: {
    itemId?: string; condition?: string; targetCorrect?: boolean; mock?: boolean;
    dissenter?: unknown; challenger?: unknown;
  };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const item = body.itemId ? getItem(body.itemId) : undefined;
  if (!item || (body.condition !== "subagents" && body.condition !== "team") || typeof body.targetCorrect !== "boolean") {
    return NextResponse.json({ error: "itemId, condition and targetCorrect are required" }, { status: 400 });
  }

  const { dissenter, challenger } = body;
  if (!agentOrNull(dissenter) || !agentOrNull(challenger) || (dissenter != null && challenger != null)) {
    return NextResponse.json({ error: "Invalid vote plan." }, { status: 400 });
  }

  if (body.mock === true && !devParamsAllowed()) {
    return NextResponse.json({ error: "Mock advice is not available in this deployment." }, { status: 403 });
  }

  try {
    const result = await orchestrate(
      item, body.condition, body.targetCorrect, { dissenter: dissenter ?? null, challenger: challenger ?? null },
      body.mock === true,
    );
    return NextResponse.json(result);
  } catch (error) {
    console.error("Advice generation failed:", error);
    return NextResponse.json({ error: "Advice is temporarily unavailable. Please try again." }, { status: 503 });
  }
}
