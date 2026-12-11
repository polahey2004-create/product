"use client";

import { useMemo, useState } from "react";
import { EventCard } from "@/components/event-card";
import { Button } from "@/components/ui/button";
import { searchInvitations } from "@/lib/search-invitations";
import type { Invitation } from "@/lib/demo-invitations";

export function EventSearch({
  invitations,
}: {
  invitations: readonly Invitation[];
}) {
  const [query, setQuery] = useState("");
  const results = useMemo(
    () => searchInvitations(invitations, query),
    [invitations, query],
  );

  function clearSearch() {
    setQuery("");
  }

  return (
    <section className="mt-10" aria-labelledby="invitations-heading">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <div className="min-w-0 flex-1">
          <label
            htmlFor="invitation-search"
            className="mb-2 text-caption font-medium text-ink"
          >
            Поиск по названию или категории
          </label>
          <input
            id="invitation-search"
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Например, кино или прогулка"
            autoComplete="off"
            aria-controls="invitation-results"
            aria-describedby="search-help"
            className="min-w-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          />
          <p id="search-help" className="mt-2 text-caption text-secondary">
            Результаты обновляются по мере ввода.
          </p>
        </div>
        {query.length > 0 && (
          <Button
            type="button"
            variant="outline"
            className="w-full sm:w-auto"
            aria-label="Очистить поиск"
            onClick={clearSearch}
          >
            Очистить поиск
          </Button>
        )}
      </div>

      <div className="mt-8">
        <h2
          id="invitations-heading"
          className="text-title font-semibold"
        >
          Подходящие приглашения
        </h2>
        <p role="status" className="mt-2 text-caption text-secondary">
          Показано приглашений: {results.length}.
        </p>
      </div>

      {results.length === 0 ? (
        <div
          id="invitation-results"
          className="mt-5 rounded-card border border-line bg-surface p-5 sm:p-8"
        >
          <h3 className="text-title font-semibold">Ничего не найдено</h3>
          <p className="mt-3 text-body text-secondary">
            По запросу «{query.trim()}» приглашений нет. Попробуйте другое
            название или категорию либо очистите поиск кнопкой выше.
          </p>
        </div>
      ) : (
        <div
          id="invitation-results"
          className="mt-5 grid min-w-0 grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-5 lg:grid-cols-3"
        >
          {results.map((invitation) => (
            <EventCard key={invitation.id} invitation={invitation} />
          ))}
        </div>
      )}
    </section>
  );
}
