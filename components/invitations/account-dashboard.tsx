"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { EventCard } from "@/components/event-card";
import { demoInvitations } from "@/lib/demo-invitations";
import { getAccountInvitationGroups } from "@/lib/invitations/account-view";
import {
  addFavorite,
  cancelParticipation,
  deleteInvitation,
  getCurrentProfile,
  getForumSnapshot,
  getMyInvitations,
  invitationErrorMessage,
  removeFavorite,
} from "@/lib/invitations/repository";
import { getSupabaseBrowserClient } from "@/lib/supabase/browser";
import type { Invitation, InvitationProfile } from "@/lib/invitations/types";
import { DemoNotice, StatusPanel } from "./page-ui";

type Tab = "participating" | "organizer" | "history";

function ignoreDemoAction() {
  return Promise.resolve();
}

function DemoDashboard() {
  return (
    <>
      <DemoNotice>Демонстрационный профиль: это вымышленные данные. Сессии и запросов к базе нет.</DemoNotice>
      <section className="account-user-card" aria-label="Профиль пользователя">
        <div className="account-user-card__top">
          <span className="account-user-card__avatar is-fallback"><img src="/forum/avatar.svg" alt="" /></span>
          <h1 className="account-user-card__name">@radar_demo</h1>
        </div>
        <div className="account-user-card__actions"><Link className="account-user-card__action" href="/account/profile">Профиль</Link></div>
      </section>
      <section className="account-event-list" aria-label="Демонстрационные мероприятия">
        {demoInvitations.slice(0, 2).map((invitation) => <EventCard
          key={invitation.id}
          invitation={invitation}
          joined={false}
          demo
          showFavoriteInDemo
          favoriteDisabled
          onToggleParticipation={ignoreDemoAction}
          onToggleFavorite={ignoreDemoAction}
        />)}
      </section>
    </>
  );
}

function AccountInvitationRow({
  invitation,
  mode,
  busy,
  isFavorite,
  favoriteBusy,
  onToggleFavorite,
  onDelete,
  onCancel,
}: {
  invitation: Invitation;
  mode: "organizer" | "participating" | "history";
  busy: boolean;
  isFavorite: boolean;
  favoriteBusy: boolean;
  onToggleFavorite: (id: string) => void;
  onDelete: (id: string) => void;
  onCancel: (id: string) => void;
}) {
  const isOrganizer = mode === "organizer" || (mode === "history" && invitation.isMine);
  return (
    <div className="account-event-entry">
      {invitation.status === "draft" ? <span className="account-event-entry__status text-caption font-bold text-secondary">Черновик</span> : null}
      <EventCard
        invitation={invitation}
        joined={mode === "participating"}
        busy={busy}
        showParticipation={mode !== "history"}
        favoriteDisabled={invitation.status !== "published"}
        isFavorite={isFavorite}
        favoriteBusy={favoriteBusy}
        onToggleParticipation={onCancel}
        onToggleFavorite={onToggleFavorite}
      />
      {isOrganizer ? <div className="account-event-entry__actions">
        <Link href={`/invitations/${encodeURIComponent(invitation.id)}/edit`}>Редактировать</Link>
        <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => onDelete(invitation.id)}>Удалить</Button>
      </div> : null}
    </div>
  );
}

export function AccountDashboard({ demoValue }: { demoValue?: string | string[] }) {
  const router = useRouter();
  const demo = typeof demoValue === "string" && ["loading", "empty", "error", "success"].includes(demoValue) ? demoValue : null;
  const [profile, setProfile] = useState<InvitationProfile | null>(null);
  const [owned, setOwned] = useState<Invitation[]>([]);
  const [participating, setParticipating] = useState<Invitation[]>([]);
  const [favoriteIds, setFavoriteIds] = useState<Set<string>>(new Set());
  const [favoriteBusyIds, setFavoriteBusyIds] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(!demo);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState("");
  const [tab, setTab] = useState<Tab>("participating");
  const [confirmed, setConfirmed] = useState(false);
  const [message, setMessage] = useState("");
  const [messageIsError, setMessageIsError] = useState(false);
  const [deleted, setDeleted] = useState(false);
  const favoriteLocks = useRef(new Set<string>());

  async function loadAccount() {
    setLoading(true);
    setError("");
    try {
      const supabase = getSupabaseBrowserClient();
      const currentProfile = await getCurrentProfile(supabase);
      if (!currentProfile) {
        router.replace("/login");
        return;
      }
      const [snapshot, ownInvitations] = await Promise.all([
        getForumSnapshot(),
        getMyInvitations(),
      ]);
      const byId = new Map(snapshot.invitations.map((item) => [item.id, item]));
      const joinedEvents = snapshot.joinedIds.map((id) => byId.get(id)).filter((item): item is Invitation => Boolean(item));
      setProfile(currentProfile);
      setOwned(ownInvitations);
      setParticipating(joinedEvents);
      setFavoriteIds(new Set(snapshot.favoriteIds));
    } catch {
      setError("Не удалось загрузить личный кабинет. Попробуйте обновить страницу.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (demo) {
      setConfirmed(false);
      return;
    }
    setConfirmed(new URLSearchParams(window.location.search).get("confirmed") === "1");
    setDeleted(new URLSearchParams(window.location.search).get("deleted") === "1");
    void loadAccount();
    // Load once per route visit; actions explicitly request a refresh.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [demo, router]);

  const groups = useMemo(() => getAccountInvitationGroups(owned, participating), [owned, participating]);
  const filtered = groups[tab];

  async function onDelete(id: string) {
    const target = owned.find((item) => item.id === id);
    if (!target || !window.confirm(`Удалить приглашение «${target.title}»?`)) return;
    setBusyId(id);
    setMessage("");
    setMessageIsError(false);
    try {
      await deleteInvitation(id);
      await loadAccount();
      setMessage("Приглашение удалено.");
    } catch (actionError) {
      setMessageIsError(true);
      setMessage(invitationErrorMessage(actionError, "Не удалось удалить приглашение."));
    } finally {
      setBusyId("");
    }
  }

  async function onCancel(id: string) {
    setBusyId(id);
    setMessage("");
    setMessageIsError(false);
    try {
      await cancelParticipation(id);
      await loadAccount();
      setMessage("Участие отменено.");
    } catch (actionError) {
      setMessageIsError(true);
      setMessage(invitationErrorMessage(actionError, "Не удалось отменить участие."));
    } finally {
      setBusyId("");
    }
  }

  async function onToggleFavorite(id: string) {
    if (favoriteLocks.current.has(id)) return;
    favoriteLocks.current.add(id);
    setFavoriteBusyIds((ids) => new Set(ids).add(id));
    setMessage("");
    setMessageIsError(false);
    const currentlySaved = favoriteIds.has(id);
    try {
      if (currentlySaved) await removeFavorite(id);
      else await addFavorite(id);
      setFavoriteIds((ids) => {
        const next = new Set(ids);
        if (currentlySaved) next.delete(id);
        else next.add(id);
        return next;
      });
    } catch (actionError) {
      setMessageIsError(true);
      setMessage(invitationErrorMessage(actionError, "Не удалось изменить избранное."));
    } finally {
      favoriteLocks.current.delete(id);
      setFavoriteBusyIds((ids) => {
        const next = new Set(ids);
        next.delete(id);
        return next;
      });
    }
  }

  async function signOut() {
    setBusyId("signout");
    const { error: signOutError } = await getSupabaseBrowserClient().auth.signOut();
    if (signOutError) {
      setMessageIsError(true);
      setMessage("Не удалось выйти из аккаунта. Попробуйте ещё раз.");
      setBusyId("");
    } else {
      router.replace("/login");
    }
  }

  if (demo === "loading") return <StatusPanel title="Загружаем личный кабинет">Демонстрационное состояние загрузки.</StatusPanel>;
  if (demo === "error") return <StatusPanel title="Не удалось загрузить личный кабинет" variant="error">Демонстрационное состояние ошибки; данных пользователя нет.</StatusPanel>;
  if (demo === "empty") return <StatusPanel title="Пока нет приглашений">В этом демонстрационном состоянии списки пусты.</StatusPanel>;
  if (demo === "success") return <DemoDashboard />;

  if (loading) return <StatusPanel title="Загружаем личный кабинет">Подождите, загружаем ваши приглашения и участия.</StatusPanel>;
  if (error) return <StatusPanel title="Не удалось загрузить профиль" variant="error" action={<Button type="button" onClick={() => void loadAccount()}>Попробовать снова</Button>}>{error}</StatusPanel>;
  if (!profile) return null;

  return (
    <div className="account-screen">
      {confirmed || deleted ? <p className="radar-inline-message radar-inline-message--success" role="status">{confirmed ? "Почта подтверждена." : "Приглашение удалено."}</p> : null}
      {message ? <p className={`radar-inline-message ${messageIsError ? "radar-inline-message--error" : "radar-inline-message--success"}`} role={messageIsError ? "alert" : "status"}>{message}</p> : null}
      <section className="account-user-card" aria-label="Профиль пользователя">
        <div className="account-user-card__top">
          <span className={`account-user-card__avatar${profile.avatarUrl ? "" : " is-fallback"}`}><img src={profile.avatarUrl || "/forum/avatar.svg"} alt="" /></span>
          <h1 className="account-user-card__name" title={`@${profile.username}`}>@{profile.username}</h1>
        </div>
        <div className="account-user-card__actions">
          <Link className="account-user-card__action" href="/account/profile"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m14 5 5 5M4 20l4.2-.8L19 8.4a2.1 2.1 0 0 0-3-3L5.2 16.2 4 20Z" /></svg><span>Профиль</span></Link>
          <button className="account-user-card__action" type="button" disabled={busyId === "signout"} onClick={() => void signOut()}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 17l5-5-5-5M15 12H3M12 3h6a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-6" /></svg><span>Выйти</span></button>
        </div>
      </section>

      <div className="account-segment" role="group" aria-label="Мероприятия профиля">
        <button type="button" aria-pressed={tab === "participating"} onClick={() => setTab("participating")}>Участвую</button>
        <button type="button" aria-pressed={tab === "organizer"} onClick={() => setTab("organizer")}>Организую</button>
        <button type="button" aria-pressed={tab === "history"} onClick={() => setTab("history")}>История</button>
      </div>
      <section className="account-event-list" aria-label={tab === "organizer" ? "Мои приглашения" : tab === "history" ? "История мероприятий" : "Мои участия"}>
        {filtered.length === 0 ? (
          <div className="account-empty" role="status">
            <h2>{tab === "organizer" ? "Пока нет приглашений" : tab === "history" ? "История пока пуста" : "Пока нет участий"}</h2>
            <p>{tab === "organizer" ? "Создайте приглашение, чтобы найти компанию." : tab === "history" ? "Завершённые мероприятия появятся здесь." : "Присоединитесь к мероприятию на форуме — оно появится здесь."}</p>
            {tab === "organizer" ? <Link href="/invitations/new">Создать приглашение</Link> : null}
          </div>
        ) : filtered.map((invitation) => (
          <AccountInvitationRow
            key={invitation.id}
            invitation={invitation}
            mode={tab}
            busy={busyId === invitation.id}
            isFavorite={favoriteIds.has(invitation.id)}
            favoriteBusy={favoriteBusyIds.has(invitation.id)}
            onToggleFavorite={(id) => void onToggleFavorite(id)}
            onDelete={(id) => void onDelete(id)}
            onCancel={(id) => void onCancel(id)}
          />
        ))}
      </section>
    </div>
  );
}
