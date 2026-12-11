import { EventSearch } from "@/components/event-search";
import { demoInvitations } from "@/lib/demo-invitations";
import { keepRussianShortWordsTogether } from "@/lib/russian-typography";

export default function Home() {
  return (
    <main className="mx-auto min-h-screen w-full max-w-home px-page py-8 sm:px-page-wide sm:py-12 lg:px-page">
      <header>
        <p className="text-caption font-semibold tracking-wide text-primary">
          РАДАР · ФОРУМ ПРИГЛАШЕНИЙ
        </p>
        <div className="mt-5 inline-flex rounded-control border border-extra-gray bg-menu-overlay px-3 py-1 text-caption font-medium text-secondary">
          Демонстрационные данные
        </div>
        <h1 className="type-heading mt-5 text-display lg:whitespace-nowrap">
          {keepRussianShortWordsTogether("Найди компанию на мероприятие")}
        </h1>
        <p className="mt-4 max-w-home-copy text-body text-secondary">
          {keepRussianShortWordsTogether(
            "Ищи приглашения по названию или интересующей тебя категории.",
          )}
        </p>
      </header>

      <EventSearch invitations={demoInvitations} />
    </main>
  );
}
