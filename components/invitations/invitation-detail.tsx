"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { demoInvitations } from "@/lib/demo-invitations";
import {
  cancelParticipation,
  deleteInvitation,
  getForumSnapshot,
  getInvitation,
  invitationErrorMessage,
  joinInvitation,
} from "@/lib/invitations/repository";
import type { Invitation, InvitationProfile } from "@/lib/invitations/types";
import type { InvitationDemoState } from "@/lib/invitations/demo";
import { keepRussianShortWordsTogether } from "@/lib/russian-typography";
import { DemoNotice, PageLinks, StatusPanel } from "./page-ui";

type ViewState = "loading" | "ready" | "empty" | "error";

export function InvitationDetail({ id, demoState = null, saved = false }: { id: string; demoState?: InvitationDemoState; saved?: boolean }) {
  const router = useRouter();
  const [viewState, setViewState] = useState<ViewState>(demoState === "empty" ? "empty" : demoState === "error" ? "error" : "loading");
  const [invitation, setInvitation] = useState<Invitation | null>(null);
  const [profile, setProfile] = useState<InvitationProfile | null>(null);
  const [joined, setJoined] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [demoMode, setDemoMode] = useState(demoState !== null);

  async function load() {
    setViewState("loading");
    try {
      const result = await getInvitation(id);
      setInvitation(result.invitation);
      setProfile(result.profile);
      if (result.profile) {
        const snapshot = await getForumSnapshot();
        setJoined(snapshot.joinedIds.includes(id));
      }
      setViewState(result.invitation ? "ready" : "empty");
    } catch {
      setViewState("error");
    }
  }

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
          if (active) setJoined(snapshot.joinedIds.includes(id));
        }
        if (active) setViewState(result.invitation ? "ready" : "empty");
      })
      .catch(() => {
        if (active) setViewState("error");
      });
    return () => { active = false; };
  }, [demoState, id]);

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
    <main className="radar-page">
      <div className="radar-page__inner radar-page__inner--detail">
        {isDemo ? <DemoNotice /> : null}
        {saved && !isDemo ? <p className="radar-inline-message radar-inline-message--success" role="status">Приглашение сохранено.</p> : null}
        <PageLinks backHref={isDemo ? "/?demo=success" : "/"}>
          <Link className="radar-text-link" href={isDemo ? "/account?demo=success" : "/account"}>Мой профиль</Link>
        </PageLinks>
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
              <p className="radar-detail__category">{keepRussianShortWordsTogether(invitation.category)}</p>
              <p className="radar-detail__date type-heading">{invitation.dateLabel}</p>
              <h1 className="type-heading text-event-page-title radar-detail__title">{keepRussianShortWordsTogether(invitation.title)}</h1>
              <p className="radar-detail__author">Организатор: <span>{invitation.authorHandle}</span></p>
            </header>
            <div className="radar-detail__facts">
              <p><strong>Когда</strong><span>{keepRussianShortWordsTogether(invitation.dateTime)}</span></p>
              <p><strong>Где</strong><span>{keepRussianShortWordsTogether(invitation.location)}</span></p>
              <p><strong>Участники</strong><span>{invitation.participantCount} из {invitation.maxParticipants}</span></p>
            </div>
            <section className="radar-detail__description" aria-labelledby="description-heading">
              <h2 id="description-heading" className="type-heading text-title">Описание</h2>
              <p>{invitation.description ? keepRussianShortWordsTogether(invitation.description) : "Организатор пока не добавил описание."}</p>
            </section>
            {message ? <p className="radar-inline-message radar-inline-message--error" role="alert">{message}</p> : null}
            <div className="radar-detail__actions">
              {isOwner ? (
                <Button asChild variant="outline"><Link href={`/invitations/${encodeURIComponent(invitation.id)}/edit`}>Редактировать</Link></Button>
              ) : null}
              {canDelete && !isDemo ? (
                <Button type="button" variant="destructive" disabled={busy} onClick={removeInvitation}>Удалить</Button>
              ) : null}
              {!isOwner && invitation.status === "published" ? (
                <Button type="button" loading={busy} aria-pressed={joined} disabled={isDemo || (isFull && !joined)} onClick={toggleParticipation}>
                  {isDemo ? "Демо" : joined ? "Не пойду" : isFull ? "Мест нет" : "Пойду!"}
                </Button>
              ) : null}
              <Button asChild variant="outline"><Link href={isDemo ? "/invitations/new?demo=empty" : "/invitations/new"}>Создать приглашение</Link></Button>
            </div>
          </article>
        )}
      </div>
    </main>
  );
}
