"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { Button } from "@/components/ui/button";
import { demoInvitations } from "@/lib/demo-invitations";
import {
  cancelParticipation,
  deleteInvitation,
  getCurrentProfile,
  getForumSnapshot,
  getMyInvitations,
  invitationErrorMessage,
} from "@/lib/invitations/repository";
import { getSupabaseBrowserClient } from "@/lib/supabase/browser";
import type { Invitation, InvitationProfile } from "@/lib/invitations/types";
import { keepRussianShortWordsTogether } from "@/lib/russian-typography";
import { DemoNotice, PageLinks, StatusPanel } from "./page-ui";

type Tab = "organizer" | "participating";
type Range = "upcoming" | "past";

function DemoDashboard() {
  return (
    <>
      <DemoNotice>Демонстрационный профиль: это вымышленные данные. Сессии и запросов к базе нет.</DemoNotice>
      <div className="radar-profile-summary">
        <div className="radar-profile-summary__avatar" aria-hidden="true">R</div>
        <div>
          <h1 className="type-heading text-title">Мой профиль</h1>
          <p className="radar-profile-summary__name">@radar_demo</p>
          <p className="radar-profile-summary__role">Демонстрационный просмотр</p>
        </div>
      </div>
      <section className="radar-account-list" aria-label="Пример организованных приглашений">
        <h2 className="type-heading text-title">Организую</h2>
        <article className="radar-account-row">
          <div className="radar-account-row__body">
            <p className="radar-account-row__status">Демонстрационная публикация</p>
            <h3 className="type-heading radar-account-row__title"><Link href={`/invitations/${demoInvitations[0].id}?demo=success`}>{demoInvitations[0].title}</Link></h3>
            <p className="radar-account-row__meta">{demoInvitations[0].dateTime} · {demoInvitations[0].location}</p>
          </div>
        </article>
      </section>
      <section className="radar-account-list" aria-label="Пример участия">
        <h2 className="type-heading text-title">Участвую</h2>
        <article className="radar-account-row">
          <div className="radar-account-row__body">
            <p className="radar-account-row__status">Демонстрационное участие</p>
            <h3 className="type-heading radar-account-row__title"><Link href={`/invitations/${demoInvitations[1].id}?demo=success`}>{demoInvitations[1].title}</Link></h3>
            <p className="radar-account-row__meta">{demoInvitations[1].dateTime} · {demoInvitations[1].location}</p>
          </div>
        </article>
      </section>
    </>
  );
}

function AccountInvitationRow({
  invitation,
  busy,
  onDelete,
}: {
  invitation: Invitation;
  busy: boolean;
  onDelete: (id: string) => void;
}) {
  const formattedDate = invitation.dateTime;
  return (
    <article className="radar-account-row">
      <div className="radar-account-row__body">
        <p className="radar-account-row__status">{invitation.status === "draft" ? "Черновик" : "Опубликовано"}</p>
        <h3 className="type-heading radar-account-row__title">
          <Link href={`/invitations/${encodeURIComponent(invitation.id)}`}>{keepRussianShortWordsTogether(invitation.title)}</Link>
        </h3>
        <p className="radar-account-row__meta">{keepRussianShortWordsTogether(formattedDate)} · {keepRussianShortWordsTogether(invitation.location)}</p>
      </div>
      <div className="radar-account-row__actions">
        <Button asChild size="sm" variant="outline"><Link href={`/invitations/${encodeURIComponent(invitation.id)}/edit`}>Редактировать</Link></Button>
        <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => onDelete(invitation.id)}>Удалить</Button>
      </div>
    </article>
  );
}

export function AccountDashboard({ demoValue }: { demoValue?: string | string[] }) {
  const router = useRouter();
  const demo = typeof demoValue === "string" && ["loading", "empty", "error", "success"].includes(demoValue) ? demoValue : null;
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<InvitationProfile | null>(null);
  const [owned, setOwned] = useState<Invitation[]>([]);
  const [participating, setParticipating] = useState<Invitation[]>([]);
  const [loading, setLoading] = useState(!demo);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState("");
  const [tab, setTab] = useState<Tab>("organizer");
  const [range, setRange] = useState<Range>("upcoming");
  const [confirmed, setConfirmed] = useState(false);
  const [message, setMessage] = useState("");
  const [deleted, setDeleted] = useState(false);

  async function loadAccount() {
    setLoading(true);
    setError("");
    try {
      const supabase = getSupabaseBrowserClient();
      const [{ data: userData, error: userError }, currentProfile] = await Promise.all([
        supabase.auth.getUser(),
        getCurrentProfile(supabase),
      ]);
      if (userError) throw userError;
      if (!userData.user || !currentProfile) {
        router.replace("/login");
        return;
      }
      const [snapshot, ownInvitations] = await Promise.all([
        getForumSnapshot(),
        getMyInvitations(),
      ]);
      const byId = new Map(snapshot.invitations.map((item) => [item.id, item]));
      const joinedEvents = snapshot.joinedIds.map((id) => byId.get(id)).filter((item): item is Invitation => Boolean(item));
      setUser(userData.user);
      setProfile(currentProfile);
      setOwned(ownInvitations);
      setParticipating(joinedEvents);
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

  const currentList = tab === "organizer" ? owned : participating;
  const filtered = useMemo(() => currentList.filter((item) => {
    const when = Date.parse(item.eventAt);
    return range === "upcoming" ? when >= Date.now() : when < Date.now();
  }), [currentList, range]);

  async function onDelete(id: string) {
    const target = owned.find((item) => item.id === id);
    if (!target || !window.confirm(`Удалить приглашение «${target.title}»?`)) return;
    setBusyId(id);
    setMessage("");
    try {
      await deleteInvitation(id);
      await loadAccount();
      setMessage("Приглашение удалено.");
    } catch (actionError) {
      setMessage(invitationErrorMessage(actionError, "Не удалось удалить приглашение."));
    } finally {
      setBusyId("");
    }
  }

  async function onCancel(id: string) {
    setBusyId(id);
    setMessage("");
    try {
      await cancelParticipation(id);
      await loadAccount();
      setMessage("Участие отменено.");
    } catch (actionError) {
      setMessage(invitationErrorMessage(actionError, "Не удалось отменить участие."));
    } finally {
      setBusyId("");
    }
  }

  async function signOut() {
    setBusyId("signout");
    const { error: signOutError } = await getSupabaseBrowserClient().auth.signOut();
    if (signOutError) {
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
  if (!user || !profile) return null;

  const initial = profile.username.slice(0, 1).toLocaleUpperCase("ru-RU");
  return (
    <>
      <PageLinks backHref="/">
        <Link className="radar-text-link" href="/invitations/new">Создать приглашение</Link>
      </PageLinks>
      {confirmed || deleted ? <p className="radar-inline-message radar-inline-message--success" role="status">{confirmed ? "Почта подтверждена." : "Приглашение удалено."}</p> : null}
      {message ? <p className="radar-inline-message radar-inline-message--success" role="status">{message}</p> : null}
      <div className="radar-profile-summary">
        <div className="radar-profile-summary__avatar" aria-hidden="true">{initial}</div>
        <div className="radar-profile-summary__identity">
          <h1 className="type-heading text-title">Мой профиль</h1>
          <p className="radar-profile-summary__name">@{profile.username}</p>
          <p className="radar-profile-summary__email">{user.email}</p>
          <p className="radar-profile-summary__role">Ваша роль: {profile.role === "moderator" ? "модератор" : "пользователь"}</p>
        </div>
        <Button type="button" variant="outline" loading={busyId === "signout"} onClick={() => void signOut()}>Выйти</Button>
      </div>

      <div className="radar-account-tabs" role="tablist" aria-label="Разделы профиля">
        <button type="button" role="tab" aria-selected={tab === "organizer"} onClick={() => setTab("organizer")}>Организую</button>
        <button type="button" role="tab" aria-selected={tab === "participating"} onClick={() => setTab("participating")}>Участвую</button>
      </div>
      <div className="radar-account-range" aria-label="Период мероприятий">
        <button type="button" aria-pressed={range === "upcoming"} onClick={() => setRange("upcoming")}>Предстоящие</button>
        <button type="button" aria-pressed={range === "past"} onClick={() => setRange("past")}>Прошедшие</button>
      </div>
      <section className="radar-account-list" aria-label={tab === "organizer" ? "Мои приглашения" : "Мои участия"}>
        {filtered.length === 0 ? (
          <StatusPanel title={tab === "organizer" ? "Пока нет приглашений" : "Пока нет участий"}>
            {tab === "organizer" ? "Создайте приглашение, чтобы найти компанию." : "Выберите мероприятие на форуме и нажмите «Пойду!»"}
          </StatusPanel>
        ) : filtered.map((invitation) => tab === "organizer" ? (
          <AccountInvitationRow key={invitation.id} invitation={invitation} busy={busyId === invitation.id} onDelete={(id) => void onDelete(id)} />
        ) : (
          <article className="radar-account-row" key={invitation.id}>
            <div className="radar-account-row__body">
              <p className="radar-account-row__status">Участие подтверждено</p>
              <h3 className="type-heading radar-account-row__title"><Link href={`/invitations/${encodeURIComponent(invitation.id)}`}>{keepRussianShortWordsTogether(invitation.title)}</Link></h3>
              <p className="radar-account-row__meta">{keepRussianShortWordsTogether(invitation.dateTime)} · {keepRussianShortWordsTogether(invitation.location)}</p>
            </div>
            <div className="radar-account-row__actions">
              <Button type="button" size="sm" variant="outline" loading={busyId === invitation.id} onClick={() => void onCancel(invitation.id)}>Отменить участие</Button>
            </div>
          </article>
        ))}
      </section>
      <div className="radar-account-footer"><Link className="radar-text-link" href="/">Перейти к форуму</Link></div>
    </>
  );
}
