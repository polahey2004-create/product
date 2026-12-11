"use client";

import { useMemo, useState } from "react";
import { EventCard } from "@/components/event-card";
import { Button } from "@/components/ui/button";
import { searchInvitations } from "@/lib/search-invitations";
import type { Invitation } from "@/lib/demo-invitations";
import { keepRussianShortWordsTogether } from "@/lib/russian-typography";

export function EventSearch({
  invitations,
}: {
  invitations: readonly Invitation[];
}) {
  const [query, setQuery] = useState("");
  const [joinedInvitationIds, setJoinedInvitationIds] = useState<Set<string>>(
    () => new Set(),
  );
  const results = useMemo(
    () => searchInvitations(invitations, query),
    [invitations, query],
  );

  function clearSearch() {
    setQuery("");
  }

  function toggleParticipation(invitationId: string) {
    setJoinedInvitationIds((currentIds) => {
      const nextIds = new Set(currentIds);
      if (nextIds.has(invitationId)) {
        nextIds.delete(invitationId);
      } else {
        nextIds.add(invitationId);
      }
      return nextIds;
    });
  }

  return (
    <section className="mt-10" aria-labelledby="invitations-heading">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <div className="min-w-0 flex-1">
          <label
            htmlFor="invitation-search"
            className="sr-only"
          >
            Поиск по названию или категории
          </label>
          <div className="search-field">
            <svg
              aria-hidden="true"
              className="search-field__icon"
              viewBox="0 0 24 24"
              fill="none"
            >
              <circle cx="10.8" cy="10.8" r="6.8" stroke="currentColor" strokeWidth="1.8" />
              <path d="m16 16 5 5" stroke="currentColor" strokeWidth="1.8" />
            </svg>
            <input
              id="invitation-search"
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Поиск по названию или категории"
              autoComplete="off"
              aria-controls="invitation-results"
              aria-describedby="search-help"
              className="search-input"
            />
          </div>
          <p id="search-help" className="sr-only">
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
        <h2 id="invitations-heading" className="type-heading text-title">
          {keepRussianShortWordsTogether("Подходящие приглашения")}
        </h2>
        <p role="status" className="mt-2 text-caption text-secondary">
          Показано приглашений: {results.length}.
        </p>
      </div>

      {results.length === 0 ? (
        <div
          id="invitation-results"
          className="mt-5 rounded-card border border-extra-gray bg-surface p-5 sm:p-8"
        >
          <h3 className="type-heading text-title">
            {keepRussianShortWordsTogether("Ничего не найдено")}
          </h3>
          <p className="mt-3 text-body text-secondary">
            {keepRussianShortWordsTogether(
              `По запросу «${query.trim()}» приглашений нет. Попробуйте другое название или категорию либо очистите поиск кнопкой выше.`,
            )}
          </p>
        </div>
      ) : (
        <div
          id="invitation-results"
          className="mt-5 grid min-w-0 grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-5 lg:grid-cols-3"
        >
          {results.map((invitation) => (
            <EventCard
              key={invitation.id}
              invitation={invitation}
              joined={joinedInvitationIds.has(invitation.id)}
              onToggleParticipation={toggleParticipation}
            />
          ))}
        </div>
      )}
    </section>
  );
}
