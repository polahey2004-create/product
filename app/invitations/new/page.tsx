import { InvitationFormScreen } from "@/components/invitations/invitation-form-screen";
import { InvitationPage, PageLinks } from "@/components/invitations/page-ui";

export default async function NewInvitationPage({
  searchParams,
}: {
  searchParams: Promise<{ demo?: string | string[] }>;
}) {
  const query = await searchParams;
  return (
    <InvitationPage className="radar-page--form">
      <PageLinks backHref="/" />
      <InvitationFormScreen demoValue={query.demo} />
    </InvitationPage>
  );
}
