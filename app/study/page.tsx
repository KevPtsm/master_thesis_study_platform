import { Suspense } from "react";
import { connection } from "next/server";
import { devParamsAllowed } from "@/lib/dev-params";
import { StudyFlow } from "./StudyFlow";

export default async function StudyPage() {
  await connection();
  return (
    <Suspense fallback={null}>
      <StudyFlow devParamsAllowed={devParamsAllowed()} />
    </Suspense>
  );
}
