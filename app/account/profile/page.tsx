import { ProfileSettings } from "@/components/account/profile-settings";

export default function AccountProfilePage() {
  return (
    <main className="radar-page radar-page--profile">
      <div className="radar-page__inner">
        <ProfileSettings />
      </div>
    </main>
  );
}
