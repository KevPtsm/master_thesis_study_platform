import { NextResponse } from "next/server";
import { getSupabase } from "@/lib/supabase";
import { chooseSequence, SEQUENCE_COUNT } from "@/lib/assignment";

/**
 * Assigns the least-used counterbalancing sequence across all participants.
 * Without a database the assignment is random and marked as such.
 */
export async function POST() {
  const random = () => NextResponse.json({ sequence: chooseSequence(new Array(SEQUENCE_COUNT).fill(0)), balanced: false });

  const supabase = getSupabase();
  if (!supabase) return random();

  const { data, error } = await supabase.from("sequence_assignments").select("sequence");
  if (error) {
    console.error("[assign] reading assignments failed:", error.message);
    return random();
  }
  const counts = Array.from(
    { length: SEQUENCE_COUNT },
    (_, index) => data.filter((row) => row.sequence === index + 1).length,
  );
  const sequence = chooseSequence(counts);
  const { error: insertError } = await supabase.from("sequence_assignments").insert({ sequence });
  if (insertError) console.error("[assign] recording assignment failed:", insertError.message);
  return NextResponse.json({ sequence, balanced: !insertError });
}
