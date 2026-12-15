"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { demoInvitations } from "@/lib/demo-invitations";
import {
  addFavorite,
  cancelParticipation,
  deleteInvitation,
  getForumSnapshot,
  getInvitation,
  invitationErrorMessage,
  joinInvitation,
  removeFavorite,
} from "@/lib/invitations/repository";
import type { Invitation, InvitationProfile } from "@/lib/invitations/types";
import type { InvitationDemoState } from "@/lib/invitations/demo";
import { keepRussianShortWordsTogether } from "@/lib/russian-typography";
import { DemoNotice, StatusPanel } from "./page-ui";

type ViewState = "loading" | "ready" | "empty" | "error";

function DetailIcon({ name }: { name: "calendar" | "pin" | "people" }) {
  const common = { fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  if (name === "calendar") return <svg viewBox="0 0 24 24" aria-hidden="true"><rect {...common} x="3.5" y="5" width="17" height="16" rx="2" /><path {...common} d="M7.5 3v4M16.5 3v4M4 9.5h16" /></svg>;
  if (name === "pin") return <svg viewBox="0 0 24 24" aria-hidden="true"><path {...common} d="M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 1 1 14 0Z" /><circle {...common} cx="12" cy="10" r="2.2" /></svg>;
  return <svg viewBox="0 0 24 24" aria-hidden="true"><path {...common} d="M16 20v-1.6a3.4 3.4 0 0 0-3.4-3.4H6.4A3.4 3.4 0 0 0 3 18.4V20M9.5 11.5a3.7 3.7 0 1 0 0-7.4 3.7 3.7 0 0 0 0 7.4ZM17 11.5a3.7 3.7 0 0 0 0-7M21 20v-1.6a3.4 3.4 0 0 0-2.5-3.3" /></svg>;
}

export function InvitationDetail({ id, demoState = null, saved = false }: { id: string; demoState?: InvitationDemoState; saved?: boolean }) {
  const router = useRouter();
  const [viewState, setViewState] = useState<ViewState>(demoState === "empty" ? "empty" : demoState === "error" ? "error" : "loading");
  const [invitation, setInvitation] = useState<Invitation | null>(null);
  const [profile, setProfile] = useState<InvitationProfile | null>(null);
  const [joined, setJoined] = useState(false);
  const [isFavorite, setIsFavorite] = useState(false);
  const [busy, setBusy] = useState(false);
  const favoriteLock = useRef(false);
  const [message, setMessage] = useState("");
  const [demoMode, setDemoMode] = useState(demoState !== null);

  useEffect(() => {
    if (demoState) {
      if (demoState === "success") {
        setInvitation(demoInvitations.find((item) => item.id === id) ?? demoInvitations[0]);
        setViewState("ready");
      }
      return;
    }
    let active = true;
    getInvitation(id)
      .then(async (result) => {
        if (!active) return;
        setInvitation(result.invitation);
        setProfile(result.profile);
        if (result.profile) {
          const snapshot = await getForumSnapshot();
          if (active) {
            setJoined(snapshot.joinedIds.includes(id));
            setIsFavorite(snapshot.favoriteIds.includes(id));
          }
        }
        if (active) setViewState(result.invitation ? "ready" : "empty");
      })
      .catch(() => {
        if (active) setViewState("error");
      });
    return () => { active = false; };
  }, [demoState, id]);

  async function load() {
    setViewState("loading");
    try {
      const result = await getInvitation(id);
      setInvitation(result.invitation);
      setProfile(result.profile);
      if (result.profile) {
        const snapshot = await getForumSnapshot();
        setJoined(snapshot.joinedIds.includes(id));
        setIsFavorite(snapshot.favoriteIds.includes(id));
      }
      setViewState(result.invitation ? "ready" : "empty");
    } catch {
      setViewState("error");
    }
  }

  async function retryDemo() {
    setDemoMode(true);
    setViewState("loading");
    window.setTimeout(() => {
      setInvitation(demoInvitations.find((item) => item.id === id) ?? demoInvitations[0]);
      setViewState("ready");
    }, 500);
  }

  async function toggleParticipation() {
    if (!invitation) return;
    if (!profile) {
      router.push("/login");
      return;
    }
    setBusy(true);
    setMessage("");
    try {
      if (joined) await cancelParticipation(invitation.id);
      else await joinInvitation(invitation.id);
      const snapshot = await getForumSnapshot();
      const updated = snapshot.invitations.find((item) => item.id === invitation.id);
      if (updated) setInvitation(updated);
      setJoined(snapshot.joinedIds.includes(invitation.id));
    } catch (error) {
      setMessage(invitationErrorMessage(error, "Не удалось изменить участие. Попробуйте ещё раз."));
    } finally {
      setBusy(false);
    }
  }

  async function toggleFavorite() {
    if (!invitation) return;
    if (!profile) {
      router.push("/login");
      return;
    }
    if (favoriteLock.current || isDemo) return;
    favoriteLock.current = true;
    setBusy(true);
    setMessage("");
    try {
      if (isFavorite) await removeFavorite(invitation.id);
      else await addFavorite(invitation.id);
      setIsFavorite((value) => !value);
    } catch (error) {
      setMessage(invitationErrorMessage(error, "Не удалось изменить избранное. Попробуйте ещё раз."));
    } finally {
      favoriteLock.current = false;
      setBusy(false);
    }
  }

  async function shareInvitation() {
    const url = window.location.href;
    try {
      if (navigator.share) await navigator.share({ title: invitation?.title ?? "Радар", url });
      else {
        await navigator.clipboard.writeText(url);
        setMessage("Ссылка на приглашение скопирована.");
      }
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") return;
      setMessage("Не удалось поделиться ссылкой.");
    }
  }

  async function removeInvitation() {
    if (!invitation) return;
    const confirmed = window.confirm(`Удалить приглашение «${invitation.title}»?`);
    if (!confirmed) return;
    setBusy(true);
    setMessage("");
    try {
      await deleteInvitation(invitation.id);
      router.push("/account?deleted=1");
    } catch (error) {
      setMessage(invitationErrorMessage(error, "Не удалось удалить приглашение."));
      setBusy(false);
    }
  }

  const canEdit = Boolean(invitation?.isMine);
  const canDelete = Boolean(canEdit || (invitation?.status === "published" && profile?.role === "moderator"));
  const isOwner = canEdit;
  const isFull = Boolean(invitation && invitation.participantCount >= invitation.maxParticipants);
  const isDemo = demoMode;

  return (
    <main className="radar-page radar-page--invitation-detail">
      <div className="radar-page__inner radar-page__inner--detail">
        <nav className="radar-detail-nav" aria-label="Навигация по приглашению">
          <Link className="radar-detail-nav__back" href={isDemo ? "/?demo=success" : "/"} aria-label="Назад к мероприятиям">
            <Image className="radar-detail-nav__artwork" src="/invitations/back.svg" width={19} height={25} alt="" aria-hidden="true" />
          </Link>
          <div className="radar-detail-nav__actions">
            <button type="button" className="radar-detail-nav__button" onClick={shareInvitation} aria-label="Поделиться приглашением">
              <Image className="radar-detail-nav__artwork" src="/invitations/share.svg" width={40} height={40} alt="" aria-hidden="true" />
            </button>
            <button type="button" className={`radar-detail-nav__button radar-detail-nav__button--favorite${isFavorite ? " is-favorite" : ""}`} onClick={toggleFavorite} aria-label={isFavorite ? "Убрать из избранного" : "Добавить в избранное"} aria-pressed={isFavorite} disabled={isDemo}>
              <svg className="radar-detail-nav__favorite-icon" viewBox="0 0 24 24" aria-hidden="true">
                <path d="M20.8 4.7a5.5 5.5 0 0 0-7.8 0L12 5.8l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8l1.1 1.1L12 21l7.8-7.4 1.1-1.1a5.5 5.5 0 0 0-.1-7.8Z" />
              </svg>
            </button>
          </div>
        </nav>
        {isDemo ? <DemoNotice /> : null}
        {saved && !isDemo ? <p className="radar-inline-message radar-inline-message--success" role="status">Приглашение сохранено.</p> : null}
        {message ? <p className="radar-inline-message radar-inline-message--error" role="alert">{message}</p> : null}
        {viewState === "loading" ? (
          <StatusPanel title="Загружаем мероприятие">Подождите, загружаем приглашение.</StatusPanel>
        ) : viewState === "error" ? (
          <StatusPanel title="Не удалось загрузить мероприятие" variant="error" action={<Button type="button" onClick={isDemo ? retryDemo : load}>Попробовать снова</Button>}>
            Проверьте подключение и повторите попытку.
          </StatusPanel>
        ) : viewState === "empty" || !invitation ? (
          <StatusPanel title="Приглашение не найдено" action={<Button asChild variant="outline"><Link href="/">Вернуться к форуму</Link></Button>}>
            Приглашение удалено или больше недоступно.
          </StatusPanel>
        ) : (
          <article className="radar-detail">
            <header className="radar-detail__header">
              <h1 className="type-heading text-event-page-title radar-detail__title">{keepRussianShortWordsTogether(invitation.title)}</h1>
              <p className="radar-detail__date type-heading">{keepRussianShortWordsTogether(invitation.dateLabel)}</p>
            </header>
            <div className="radar-detail__facts" aria-label="Информация о мероприятии">
              <p><DetailIcon name="calendar" /><span>{keepRussianShortWordsTogether(invitation.dateTime)}</span></p>
              <p><DetailIcon name="pin" /><span>{keepRussianShortWordsTogether(invitation.location)}</span></p>
              <p><DetailIcon name="people" /><span>{invitation.participantCount} / {invitation.maxParticipants}</span></p>
            </div>
            <div className="radar-detail__organizer">
              <Image className={`radar-detail__organizer-avatar${invitation.authorAvatarUrl ? "" : " is-fallback"}`} src={invitation.authorAvatarUrl || "/forum/avatar.svg"} width={36} height={36} alt="" />
              <span>{invitation.authorHandle}</span>
            </div>
            <section className="radar-detail__description" aria-label="Описание мероприятия">
              <span className="radar-detail__description-shape" aria-hidden="true" />
              <p>{invitation.description ? keepRussianShortWordsTogether(invitation.description) : "Организатор пока не добавил описание."}</p>
            </section>
            <div className="radar-detail__actions">
              {isOwner ? (
                <Button asChild variant="outline" className="radar-detail__manage-action"><Link href={`/invitations/${encodeURIComponent(invitation.id)}/edit`}>Редактировать</Link></Button>
              ) : null}
              {canDelete && !isDemo ? (
                <Button type="button" variant="destructive" className="radar-detail__manage-action" disabled={busy} onClick={removeInvitation}>Удалить</Button>
              ) : null}
              {!isOwner && invitation.status === "published" ? (
                <>
                  <Button type="button" variant="outline" className="radar-detail__contact" disabled aria-describedby="radar-detail-chat-unavailable">
                    Написать организатору
                  </Button>
                  {joined ? (
                    <div className="radar-detail__joined-actions">
                      <Button type="button" className="radar-detail__chat-entry" disabled aria-describedby="radar-detail-chat-unavailable">
                        <span>Перейти в беседу</span>
                        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12h15m-6-6 6 6-6 6" /></svg>
                      </Button>
                      <Button type="button" variant="outline" className="radar-detail__leave" loading={busy} aria-pressed={joined} onClick={toggleParticipation}>
                        Не пойду
                      </Button>
                    </div>
                  ) : (
                    <Button className="radar-detail__join" type="button" loading={busy} aria-pressed={joined} disabled={isDemo || isFull} onClick={toggleParticipation}>
                      {isDemo ? "Демо" : isFull ? "Мест нет" : "Пойду!"}
                    </Button>
                  )}
                  <span className="sr-only" id="radar-detail-chat-unavailable">Переписка пока недоступна.</span>
                </>
              ) : null}
            </div>
          </article>
        )}
      </div>
    </main>
  );
}
