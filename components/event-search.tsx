"use client";

import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { EventCard } from "@/components/event-card";
import { Button } from "@/components/ui/button";
import { demoInvitations } from "@/lib/demo-invitations";
import { addFavorite, cancelParticipation, getForumSnapshot, invitationErrorMessage, joinInvitation, removeFavorite } from "@/lib/invitations/repository";
import type { ForumSnapshot, Invitation } from "@/lib/invitations/types";
import type { InvitationDemoState } from "@/lib/invitations/demo";
import { searchInvitations } from "@/lib/search-invitations";
import { keepRussianShortWordsTogether } from "@/lib/russian-typography";
import { DemoNotice, StatusPanel } from "@/components/invitations/page-ui";
import { useRadarTheme } from "@/components/theme-provider";
import { getSupabaseBrowserClient } from "@/lib/supabase/browser";

type RequestState = "loading" | "ready" | "error";

export function EventSearch({ demoState = null }: { demoState?: InvitationDemoState }) {
  const router = useRouter();
  const { theme } = useRadarTheme();
  const [query, setQuery] = useState("");
  const [reloadVersion, setReloadVersion] = useState(0);
  const [requestState, setRequestState] = useState<RequestState>("loading");
  const [snapshot, setSnapshot] = useState<ForumSnapshot>({ invitations: [], joinedIds: [], favoriteIds: [], profile: null, ownedIds: [] });
  const [joinedIds, setJoinedIds] = useState<Set<string>>(new Set());
  const [favoriteIds, setFavoriteIds] = useState<Set<string>>(new Set());
  const [busyIds, setBusyIds] = useState<Set<string>>(new Set());
  const [favoriteBusyIds, setFavoriteBusyIds] = useState<Set<string>>(new Set());
  const [actionError, setActionError] = useState("");
  const [demoView, setDemoView] = useState<InvitationDemoState>(demoState);
  const actionGeneration = useRef(0);
  const actionLocks = useRef(new Map<string, number>());

  useEffect(() => {
    if (demoState) return;
    let active = true;
    let requestId = 0;
    const refresh = async () => {
      const currentRequest = ++requestId;
      try {
        const next = await getForumSnapshot();
        if (!active || currentRequest !== requestId) return;
        setSnapshot(next);
        setJoinedIds(new Set(next.joinedIds));
        setFavoriteIds(new Set(next.favoriteIds));
        setRequestState("ready");
      } catch {
        if (active && currentRequest === requestId) setRequestState("error");
      }
    };
    void refresh();
    const { data: { subscription } } = getSupabaseBrowserClient().auth.onAuthStateChange(() => {
      actionGeneration.current += 1;
      actionLocks.current.clear();
      requestId += 1;
      setSnapshot({ invitations: [], joinedIds: [], favoriteIds: [], profile: null, ownedIds: [] });
      setJoinedIds(new Set());
      setFavoriteIds(new Set());
      setBusyIds(new Set());
      setFavoriteBusyIds(new Set());
      setActionError("");
      setRequestState("loading");
      window.setTimeout(() => { if (active) void refresh(); }, 0);
    });
    return () => {
      active = false;
      actionGeneration.current += 1;
      actionLocks.current.clear();
      subscription.unsubscribe();
    };
  }, [demoState, reloadVersion]);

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
    const actionKey = `participation:${invitationId}`;
    const generation = actionGeneration.current;
    if (actionLocks.current.has(actionKey)) return;
    actionLocks.current.set(actionKey, generation);
    setActionError("");
    setBusyIds((ids) => new Set(ids).add(invitationId));
    const alreadyJoined = joinedIds.has(invitationId);
    try {
      if (alreadyJoined) await cancelParticipation(invitationId);
      else await joinInvitation(invitationId);
      const updated = await getForumSnapshot();
      if (actionGeneration.current !== generation) return;
      setSnapshot(updated);
      setJoinedIds(new Set(updated.joinedIds));
    } catch (error) {
      if (actionGeneration.current === generation) setActionError(invitationErrorMessage(error, "Не удалось изменить участие. Попробуйте ещё раз."));
    } finally {
      if (actionLocks.current.get(actionKey) === generation) actionLocks.current.delete(actionKey);
      if (actionGeneration.current === generation) {
        setBusyIds((ids) => {
          const next = new Set(ids);
          next.delete(invitationId);
          return next;
        });
      }
    }
  }

  async function toggleFavorite(invitationId: string) {
    if (!snapshot.profile) {
      router.push("/login");
      return;
    }
    const actionKey = `favorite:${invitationId}`;
    const generation = actionGeneration.current;
    if (actionLocks.current.has(actionKey)) return;
    actionLocks.current.set(actionKey, generation);
    setFavoriteBusyIds((ids) => new Set(ids).add(invitationId));
    setActionError("");
    const currentlySaved = favoriteIds.has(invitationId);
    try {
      if (currentlySaved) await removeFavorite(invitationId);
      else await addFavorite(invitationId);
      if (actionGeneration.current !== generation) return;
      setFavoriteIds((ids) => {
        const next = new Set(ids);
        if (currentlySaved) next.delete(invitationId);
        else next.add(invitationId);
        return next;
      });
    } catch (error) {
      if (actionGeneration.current === generation) setActionError(invitationErrorMessage(error, "Не удалось изменить избранное. Попробуйте ещё раз."));
    } finally {
      if (actionLocks.current.get(actionKey) === generation) actionLocks.current.delete(actionKey);
      if (actionGeneration.current === generation) {
        setFavoriteBusyIds((ids) => {
          const next = new Set(ids);
          next.delete(invitationId);
          return next;
        });
      }
    }
  }

  function load() {
    setRequestState("loading");
    setReloadVersion((version) => version + 1);
  }

  function retryDemo() {
    setDemoView("loading");
    window.setTimeout(() => setDemoView("success"), 500);
  }

  return (
    <section className="forum-layout" aria-labelledby="invitations-heading">
      <div className="forum-controls">
        <div className="forum-search-row">
          <label htmlFor="invitation-search" className="sr-only">Поиск по названию или категории</label>
          <div className="search-field forum-search-field">
            <svg aria-hidden="true" className="search-field__icon" viewBox="0 0 24 24" fill="none">
              <circle cx="10.8" cy="10.8" r="6.8" stroke="currentColor" strokeWidth="1.8" />
              <path d="m16 16 5 5" stroke="currentColor" strokeWidth="1.8" />
            </svg>
            <input
              id="invitation-search"
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Поиск"
              autoComplete="off"
              aria-controls="invitation-results"
              aria-describedby="search-help"
              className="search-input"
            />
            {query.length > 0 ? <button className="forum-search-clear" type="button" aria-label="Очистить поиск" onClick={() => setQuery("")}>×</button> : null}
          </div>
          <p id="search-help" className="sr-only">Результаты обновляются по мере ввода.</p>
        </div>

        <div className="forum-segment" role="tablist" aria-label="Разделы мероприятий">
          <span className="forum-segment__item is-selected" role="tab" aria-selected="true">Форум</span>
          <span className="forum-segment__item" role="tab" aria-selected="false" aria-disabled="true">Афиша</span>
          <span className="forum-segment__item" role="tab" aria-selected="false" aria-disabled="true">Организаторы</span>
        </div>

        <div className="forum-actions" aria-label="Инструменты форума">
          <span className="forum-action forum-action--map" aria-disabled="true">
            <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M12 21s7-7.2 7-13a7 7 0 1 0-14 0c0 5.8 7 13 7 13Z"/><circle cx="12" cy="8" r="2.3"/></svg>
            <span>Карта</span>
          </span>
          <span className="forum-action forum-action--filters" aria-disabled="true">
            <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M4 6h16M4 12h16M4 18h16"/><circle cx="9" cy="6" r="2"/><circle cx="15" cy="12" r="2"/><circle cx="8" cy="18" r="2"/></svg>
            <span>Фильтры</span>
          </span>
          <Link className="forum-action forum-action--create" href="/invitations/new" aria-label="Создать мероприятие">
            <Image src={theme === "pink" ? "/forum/create-event-pink.svg" : "/forum/create-event-lime.svg"} width={23} height={23} alt="" aria-hidden="true" />
          </Link>
        </div>
      </div>

      <div className="forum-feed" aria-labelledby="invitations-heading">
      <div className="forum-feed__scroll">
      {demoMode ? <DemoNotice /> : null}
      <h2 id="invitations-heading" className="sr-only">Форум приглашений</h2>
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
        <div id="invitation-results" className="forum-empty">
          <h3 className="type-heading text-title">{keepRussianShortWordsTogether(query.trim() ? "Ничего не найдено" : "Пока нет приглашений")}</h3>
          <p className="mt-3 text-body text-secondary">
            {keepRussianShortWordsTogether(query.trim()
              ? `По запросу «${query.trim()}» приглашений нет. Попробуйте другое название или категорию либо очистите поиск кнопкой выше.`
              : "Опубликованных приглашений пока нет. Создайте первое приглашение.")}
          </p>
          {!query.trim() ? <Link className="radar-text-link mt-4 inline-flex" href="/invitations/new">Создать приглашение</Link> : null}
        </div>
      ) : (
        <div id="invitation-results" className="forum-results">
          {results.map((invitation) => (
            <EventCard
              key={invitation.id}
              invitation={invitation}
              joined={joinedIds.has(invitation.id)}
              busy={busyIds.has(invitation.id)}
              demo={demoMode}
              onToggleParticipation={toggleParticipation}
              isFavorite={favoriteIds.has(invitation.id)}
              favoriteBusy={favoriteBusyIds.has(invitation.id)}
              onToggleFavorite={toggleFavorite}
            />
          ))}
        </div>
      )}
      </div>
      </div>
    </section>
  );
}
