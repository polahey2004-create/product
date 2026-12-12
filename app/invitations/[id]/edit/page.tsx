import { InvitationFormScreen } from "@/components/invitations/invitation-form-screen";
import { InvitationPage, PageLinks } from "@/components/invitations/page-ui";

export default async function EditInvitationPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ demo?: string | string[] }>;
}) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  return (
    <InvitationPage className="radar-page--form">
      <PageLinks backHref={`/invitations/${encodeURIComponent(id)}`} backLabel="К приглашению" />
      <InvitationFormScreen id={id} edit demoValue={query.demo} />
    </InvitationPage>
  );
}
