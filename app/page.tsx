import { EventSearch } from "@/components/event-search";
import { demoInvitations } from "@/lib/demo-invitations";

export default function Home() {
  return (
    <main className="mx-auto min-h-screen w-full max-w-6xl px-5 py-8 sm:px-8 sm:py-12">
      <header className="max-w-3xl">
        <p className="text-caption font-semibold tracking-wide text-primary">
          РАДАР · ФОРУМ ПРИГЛАШЕНИЙ
        </p>
        <div className="mt-5 inline-flex rounded-control border border-primary bg-surface px-3 py-1 text-caption font-medium text-primary">
          Демонстрационные данные
        </div>
        <h1 className="mt-5 text-display font-semibold">
          Найди компанию на мероприятие
        </h1>
        <p className="mt-4 max-w-2xl text-body text-secondary">
          Ищи приглашения по названию или интересующей тебя категории.
        </p>
      </header>

      <EventSearch invitations={demoInvitations} />
    </main>
  );
}
