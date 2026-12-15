import { EventSearch } from "@/components/event-search";
import { Button } from "@/components/ui/button";
import { getInvitationDemoState } from "@/lib/invitations/demo";
import { keepRussianShortWordsTogether } from "@/lib/russian-typography";
import Link from "next/link";

export default async function Home({
  searchParams,
}: {
  searchParams: Promise<{ demo?: string | string[] }>;
}) {
  const params = await searchParams;
  const demoState = getInvitationDemoState(params.demo);
  return (
    <main className="radar-forum mx-auto min-h-screen w-full max-w-home px-page py-8 sm:px-page-wide sm:py-12 lg:px-page">
      <header>
        <p className="text-caption font-semibold tracking-wide text-primary">
          РАДАР · ФОРУМ ПРИГЛАШЕНИЙ
        </p>
        <h1 className="type-heading radar-forum__title mt-5 text-display lg:whitespace-nowrap">
          {keepRussianShortWordsTogether("Найди компанию на мероприятие")}
        </h1>
        <p className="mt-4 max-w-home-copy text-body text-secondary">
          {keepRussianShortWordsTogether(
            "Ищи приглашения по названию или интересующей тебя категории.",
          )}
        </p>
        <div className="radar-home-actions">
          <Button asChild><Link href="/invitations/new">Создать приглашение</Link></Button>
          <Button asChild variant="outline"><Link href="/account">Мои приглашения</Link></Button>
        </div>
      </header>

      <EventSearch demoState={demoState} />
    </main>
  );
}
