"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { EventCard } from "@/components/event-card";
import { Button } from "@/components/ui/button";
import { demoInvitations } from "@/lib/demo-invitations";
import { cancelParticipation, getForumSnapshot, invitationErrorMessage, joinInvitation } from "@/lib/invitations/repository";
import type { ForumSnapshot, Invitation } from "@/lib/invitations/types";
import type { InvitationDemoState } from "@/lib/invitations/demo";
import { searchInvitations } from "@/lib/search-invitations";
import { keepRussianShortWordsTogether } from "@/lib/russian-typography";
import { DemoNotice, StatusPanel } from "@/components/invitations/page-ui";

type RequestState = "loading" | "ready" | "error";

export function EventSearch({ demoState = null }: { demoState?: InvitationDemoState }) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [requestState, setRequestState] = useState<RequestState>("loading");
  const [snapshot, setSnapshot] = useState<ForumSnapshot>({ invitations: [], joinedIds: [], profile: null, ownedIds: [] });
  const [joinedIds, setJoinedIds] = useState<Set<string>>(new Set());
  const [busyIds, setBusyIds] = useState<Set<string>>(new Set());
  const [actionError, setActionError] = useState("");
  const [demoView, setDemoView] = useState<InvitationDemoState>(demoState);

  async function load() {
    setRequestState("loading");
    try {
      const next = await getForumSnapshot();
      setSnapshot(next);
      setJoinedIds(new Set(next.joinedIds));
      setRequestState("ready");
    } catch {
      setRequestState("error");
    }
  }

  useEffect(() => {
    if (demoState) return;
    let active = true;
    getForumSnapshot()
      .then((next) => {
        if (!active) return;
        setSnapshot(next);
        setJoinedIds(new Set(next.joinedIds));
        setRequestState("ready");
      })
      .catch(() => {
        if (active) setRequestState("error");
      });
    return () => { active = false; };
  }, [demoState]);

  const demoMode = demoView !== null;
  const invitations: readonly Invitation[] = useMemo(() => {
    if (demoMode) return demoView === "success" ? demoInvitations : [];

    const ownedIds = new Set(snapshot.ownedIds);
    return snapshot.invitations.map((invitation) => ({
      ...invitation,
      isMine: ownedIds.has(invitation.id),
    }));
  }, [demoMode, demoView, snapshot.invitations, snapshot.ownedIds]);
  const results = useMemo(() => searchInvitations(invitations, query), [invitations, query]);
  const isLoading = demoMode ? demoView === "loading" : requestState === "loading";
  const isError = demoMode ? demoView === "error" : requestState === "error";

  async function toggleParticipation(invitationId: string) {
    if (!snapshot.profile) {
      router.push("/login");
      return;
    }
    setActionError("");
    setBusyIds((ids) => new Set(ids).add(invitationId));
    const alreadyJoined = joinedIds.has(invitationId);
    try {
      if (alreadyJoined) await cancelParticipation(invitationId);
      else await joinInvitation(invitationId);
      const updated = await getForumSnapshot();
      setSnapshot(updated);
      setJoinedIds(new Set(updated.joinedIds));
    } catch (error) {
      setActionError(invitationErrorMessage(error, "Не удалось изменить участие. Попробуйте ещё раз."));
    } finally {
      setBusyIds((ids) => {
        const next = new Set(ids);
        next.delete(invitationId);
        return next;
      });
    }
  }

  function retryDemo() {
    setDemoView("loading");
    window.setTimeout(() => setDemoView("success"), 500);
  }

  return (
    <section className="mt-10" aria-labelledby="invitations-heading">
      {demoMode ? <DemoNotice /> : null}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <div className="min-w-0 flex-1">
          <label htmlFor="invitation-search" className="sr-only">Поиск по названию или категории</label>
          <div className="search-field">
            <svg aria-hidden="true" className="search-field__icon" viewBox="0 0 24 24" fill="none">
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
          <p id="search-help" className="sr-only">Результаты обновляются по мере ввода.</p>
        </div>
        {query.length > 0 ? (
          <Button type="button" variant="outline" className="w-full sm:w-auto" aria-label="Очистить поиск" onClick={() => setQuery("")}>
            Очистить поиск
          </Button>
        ) : null}
      </div>

      <div className="mt-8">
        <h2 id="invitations-heading" className="type-heading text-title">{keepRussianShortWordsTogether("Подходящие приглашения")}</h2>
        {!isLoading && !isError ? <p role="status" className="mt-2 text-caption text-secondary">Показано приглашений: {results.length}.</p> : null}
      </div>

      {actionError ? <p className="radar-inline-message radar-inline-message--error" role="alert">{actionError}</p> : null}
      {isLoading ? (
        <StatusPanel title="Загружаем приглашения" variant="neutral">
          Подождите, загружаем опубликованные приглашения.
        </StatusPanel>
      ) : isError ? (
        <StatusPanel
          title="Не удалось загрузить приглашения"
          variant="error"
          action={<Button type="button" onClick={demoMode ? retryDemo : load}>Попробовать снова</Button>}
        >
          Проверьте подключение и повторите попытку.
        </StatusPanel>
      ) : results.length === 0 ? (
        <div id="invitation-results" className="mt-5 rounded-card border border-extra-gray bg-surface p-5 sm:p-8">
          <h3 className="type-heading text-title">{keepRussianShortWordsTogether(query.trim() ? "Ничего не найдено" : "Пока нет приглашений")}</h3>
          <p className="mt-3 text-body text-secondary">
            {keepRussianShortWordsTogether(query.trim()
              ? `По запросу «${query.trim()}» приглашений нет. Попробуйте другое название или категорию либо очистите поиск кнопкой выше.`
              : "Опубликованных приглашений пока нет. Создайте первое приглашение.")}
          </p>
          {!query.trim() ? <Link className="radar-text-link mt-4 inline-flex" href="/invitations/new">Создать приглашение</Link> : null}
        </div>
      ) : (
        <div id="invitation-results" className="mt-5 grid min-w-0 grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-5 lg:grid-cols-3">
          {results.map((invitation) => (
            <EventCard
              key={invitation.id}
              invitation={invitation}
              joined={joinedIds.has(invitation.id)}
              busy={busyIds.has(invitation.id)}
              demo={demoMode}
              onToggleParticipation={toggleParticipation}
            />
          ))}
        </div>
      )}
    </section>
  );
}
