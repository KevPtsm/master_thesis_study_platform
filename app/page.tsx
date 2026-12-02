import { Suspense } from "react";
import { connection } from "next/server";
import { devParamsAllowed } from "@/lib/dev-params";
import { Welcome } from "./Welcome";

export default async function Home() {
  await connection();
  return (
    <Suspense fallback={null}>
      <Welcome devParamsAllowed={devParamsAllowed()} />
    </Suspense>
  );
}
