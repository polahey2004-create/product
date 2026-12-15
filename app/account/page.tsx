import { AccountDashboard } from "@/components/invitations/account-dashboard";
import { InvitationPage } from "@/components/invitations/page-ui";

export default async function AccountPage({
  searchParams,
}: {
  searchParams: Promise<{ demo?: string | string[] }>;
}) {
  const query = await searchParams;
  return (
    <InvitationPage className="radar-page--account">
      <AccountDashboard demoValue={query.demo} />
    </InvitationPage>
  );
}
