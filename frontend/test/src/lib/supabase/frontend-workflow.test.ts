import { assertEquals } from "jsr:@std/assert";

const workflow = await Deno.readTextFile(
  new URL("../../../../../.github/workflows/frontend.yml", import.meta.url),
);

function getWorkflowStep(name: string): string {
  const marker = `      - name: ${name}`;
  const start = workflow.indexOf(marker);
  if (start < 0) return "";

  const nextStep = workflow.indexOf("\n      - name:", start + marker.length);
  return workflow.slice(start, nextStep < 0 ? undefined : nextStep);
}

for (const stepName of ["Test frontend with Vitest", "Build frontend"]) {
  Deno.test(`${stepName} has CI-only Supabase client values`, () => {
    const step = getWorkflowStep(stepName);

    assertEquals(
      step.includes("VITE_SUPABASE_URL: https://mathventure-ci-placeholder.supabase.co"),
      true,
    );
    assertEquals(step.includes("VITE_SUPABASE_ANON_KEY: ci-placeholder-anon-key"), true);
  });
}
