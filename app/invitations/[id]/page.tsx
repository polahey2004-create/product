import { InvitationDetail } from "@/components/invitations/invitation-detail";
import { getInvitationDemoState } from "@/lib/invitations/demo";

export default async function InvitationPageRoute({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ demo?: string | string[]; saved?: string }>;
}) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const demoState = getInvitationDemoState(query.demo);
  return <InvitationDetail id={id} demoState={demoState} saved={query.saved === "1"} />;
}
