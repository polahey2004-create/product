import { AssistantExperience } from "@/components/assistant/assistant-experience";

type AssistantDemoState = "loading" | "error" | "timeout";

export default async function AssistantPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const demo = (await searchParams).demo;
  const demoState = typeof demo === "string" && ["loading", "error", "timeout"].includes(demo)
    ? demo as AssistantDemoState
    : undefined;

  return <AssistantExperience key={demoState ?? "live"} demoState={demoState} />;
}
