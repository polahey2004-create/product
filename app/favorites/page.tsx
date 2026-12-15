"use client";

import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { EventCard } from "@/components/event-card";
import { InvitationPage, StatusPanel } from "@/components/invitations/page-ui";
import {
  cancelParticipation,
  getForumSnapshot,
  invitationErrorMessage,
  joinInvitation,
  removeFavorite,
} from "@/lib/invitations/repository";
import type { ForumSnapshot } from "@/lib/invitations/types";
import { getSupabaseBrowserClient } from "@/lib/supabase/browser";

const emptySnapshot: ForumSnapshot = {
  invitations: [],
  joinedIds: [],
  favoriteIds: [],
  profile: null,
  ownedIds: [],
};

export default function FavoritesPage() {
  const router = useRouter();
  const [snapshot, setSnapshot] = useState(emptySnapshot);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [participationBusyIds, setParticipationBusyIds] = useState<Set<string>>(new Set());
  const [favoriteBusyIds, setFavoriteBusyIds] = useState<Set<string>>(new Set());
  const [filter, setFilter] = useState<"all" | "forum">("all");
  const actionGeneration = useRef(0);
  const locks = useRef(new Map<string, number>());

  useEffect(() => {
    let active = true;
    let requestId = 0;
    const refresh = async () => {
      const currentRequest = ++requestId;
      setLoading(true);
      setError("");
      try {
        const next = await getForumSnapshot();
        if (!active || currentRequest !== requestId) return;
        if (!next.profile) {
          router.replace("/login");
          return;
        }
        setSnapshot(next);
      } catch {
        if (active && currentRequest === requestId) setError("Не удалось загрузить избранное. Попробуйте ещё раз.");
      } finally {
        if (active && currentRequest === requestId) setLoading(false);
      }
    };
    void refresh();
    const { data: { subscription } } = getSupabaseBrowserClient().auth.onAuthStateChange(() => {
      actionGeneration.current += 1;
      locks.current.clear();
      requestId += 1;
      setSnapshot(emptySnapshot);
      setLoading(true);
      setError("");
      setParticipationBusyIds(new Set());
      setFavoriteBusyIds(new Set());
      window.setTimeout(() => { if (active) void refresh(); }, 0);
    });
    return () => {
      active = false;
      actionGeneration.current += 1;
      locks.current.clear();
      subscription.unsubscribe();
    };
  }, [router]);

  async function toggleParticipation(invitationId: string) {
    if (!snapshot.profile) {
      router.push("/login");
      return;
    }
    const actionKey = `participation:${invitationId}`;
    const generation = actionGeneration.current;
    if (locks.current.has(actionKey)) return;
    locks.current.set(actionKey, generation);
    setParticipationBusyIds((ids) => new Set(ids).add(invitationId));
    const joined = snapshot.joinedIds.includes(invitationId);
    try {
      if (joined) await cancelParticipation(invitationId);
      else await joinInvitation(invitationId);
      const updated = await getForumSnapshot();
      if (actionGeneration.current === generation) setSnapshot(updated);
    } catch (cause) {
      if (actionGeneration.current === generation) setError(invitationErrorMessage(cause, "Не удалось изменить участие. Попробуйте ещё раз."));
    } finally {
      if (locks.current.get(actionKey) === generation) locks.current.delete(actionKey);
      if (actionGeneration.current === generation) {
        setParticipationBusyIds((ids) => {
          const next = new Set(ids);
          next.delete(invitationId);
          return next;
        });
      }
    }
  }

  async function removeFromFavorites(invitationId: string) {
    const actionKey = `favorite:${invitationId}`;
    const generation = actionGeneration.current;
    if (locks.current.has(actionKey)) return;
    locks.current.set(actionKey, generation);
    setFavoriteBusyIds((ids) => new Set(ids).add(invitationId));
    setError("");
    try {
      await removeFavorite(invitationId);
      if (actionGeneration.current === generation) {
        setSnapshot((current) => ({
          ...current,
          favoriteIds: current.favoriteIds.filter((id) => id !== invitationId),
        }));
      }
    } catch (cause) {
      if (actionGeneration.current === generation) setError(invitationErrorMessage(cause, "Не удалось убрать мероприятие из избранного."));
    } finally {
      if (locks.current.get(actionKey) === generation) locks.current.delete(actionKey);
      if (actionGeneration.current === generation) {
        setFavoriteBusyIds((ids) => {
          const next = new Set(ids);
          next.delete(invitationId);
          return next;
        });
      }
    }
  }

  const favoriteSet = new Set(snapshot.favoriteIds);
  const favorites = snapshot.invitations
    .filter((invitation) => favoriteSet.has(invitation.id))
    .map((invitation) => ({
      ...invitation,
      isMine: snapshot.ownedIds.includes(invitation.id),
    }));
  const visibleFavorites = filter === "forum" ? favorites : favorites;
  const showEmptyState = !loading && !(error && favorites.length === 0) && visibleFavorites.length === 0;

  return (
    <InvitationPage className="radar-page--favorites">
      <section className={`favorites-page${showEmptyState ? " favorites-page--empty" : ""}`} aria-labelledby="favorites-heading">
        <header className="favorites-heading-row">
          <h1 id="favorites-heading" className="type-heading text-title">Избранное</h1>
          <Image className="favorites-heading-art" src="/favorites/heart.png" width={1374} height={1145} alt="" priority />
        </header>
        <div className="favorites-segment" role="group" aria-label="Тип мероприятий">
          <button type="button" aria-pressed={filter === "all"} onClick={() => setFilter("all")}>Все</button>
          <button type="button" aria-pressed={filter === "forum"} onClick={() => setFilter("forum")}>Форум</button>
          <button type="button" disabled aria-disabled="true" title="Раздел появится вместе с афишей">Афиша</button>
          <button type="button" disabled aria-disabled="true" title="Раздел появится вместе с каталогом организаторов">Организаторы</button>
        </div>
        {error ? <p className="radar-inline-message radar-inline-message--error" role="alert">{error}</p> : null}
        {loading ? <StatusPanel title="Загружаем избранное">Проверяем сохранённые мероприятия.</StatusPanel> : error && favorites.length === 0 ? (
          <StatusPanel title="Не удалось загрузить избранное" variant="error" action={<button className="radar-text-link" type="button" onClick={() => window.location.reload()}>Попробовать снова</button>} />
        ) : visibleFavorites.length === 0 ? (
          <div className="favorites-empty" role="status">
            <h2 className="type-heading">Пока ничего нет</h2>
            <p>Добавленные в избранное мероприятия появятся здесь</p>
            <Link className="favorites-empty__action" href="/">Перейти на главную</Link>
          </div>
        ) : (
          <div className="forum-results favorites-results">
            {visibleFavorites.map((invitation) => (
              <EventCard
                key={invitation.id}
                invitation={invitation}
                joined={snapshot.joinedIds.includes(invitation.id)}
                busy={participationBusyIds.has(invitation.id)}
                onToggleParticipation={toggleParticipation}
                isFavorite
                favoriteBusy={favoriteBusyIds.has(invitation.id)}
                onToggleFavorite={removeFromFavorites}
              />
            ))}
          </div>
        )}
      </section>
    </InvitationPage>
  );
}
