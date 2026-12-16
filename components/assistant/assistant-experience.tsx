"use client";

import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { EventCard } from "@/components/event-card";
import { getForumSnapshot, joinInvitation, cancelParticipation, addFavorite, removeFavorite, invitationErrorMessage } from "@/lib/invitations/repository";
import { getSupabaseBrowserClient } from "@/lib/supabase/browser";
import type { ForumSnapshot } from "@/lib/invitations/types";
import { AssistantApiError, makeAssistantApiError, parseAssistantApiReply } from "@/lib/assistant/client-response";
import {
  clearAssistantSession,
  readAssistantSession,
  writeAssistantSession,
  type StoredAssistantTurn,
} from "@/lib/assistant/session";
import type { AssistantConversationMessage } from "@/lib/assistant/core";

const SUGGESTIONS = ["Хочу на концерт", "Хочу найти компанию", "Куда сходить на выходных?"];
type Turn = { id: number; query: string; status: "loading" | "done" | "error"; message?: string; errorCode?: string; events?: Array<{ id: string; reason: string }> };
type ApiReply = { status: string; message: string; recommendations: Array<{ event: { invitation_id: string }; reason: string }> };
type AssistantDemoState = "loading" | "error" | "timeout";

export function AssistantExperience({ demoState }: { demoState?: AssistantDemoState }) {
  const router = useRouter();
  const [previewState, setPreviewState] = useState(demoState);
  const [query, setQuery] = useState("");
  const [turns, setTurns] = useState<Turn[]>(() => demoState === "loading"
    ? [{ id: 1, query: "", status: "loading" }]
    : demoState === "error" || demoState === "timeout"
      ? [{ id: 1, query: "", status: "error", errorCode: demoState === "timeout" ? "assistant_timeout" : "model_output_invalid", message: demoState === "timeout" ? "Помощник не ответил вовремя. Попробуйте отправить запрос ещё раз." : "Ответ помощника не удалось проверить. Попробуйте запросить рекомендации ещё раз." }]
      : []);
  const [busy, setBusy] = useState(false);
  const [snapshot, setSnapshot] = useState<ForumSnapshot | null>(null);
  const [snapshotError, setSnapshotError] = useState(false);
  const [snapshotLoading, setSnapshotLoading] = useState(!demoState);
  const [userId, setUserId] = useState<string | null>(null);
  const [sessionReady, setSessionReady] = useState(false);
  const [actionError, setActionError] = useState("");
  const [joinedIds, setJoinedIds] = useState<Set<string>>(new Set());
  const [favoriteIds, setFavoriteIds] = useState<Set<string>>(new Set());
  const [actionBusy, setActionBusy] = useState<Set<string>>(new Set());
  const lock = useRef(false);
  const seq = useRef(0);
  const endRef = useRef<HTMLDivElement>(null);
  const threadRef = useRef<HTMLDivElement>(null);
  const activeUserId = useRef<string | null | undefined>(undefined);
  const authResolved = useRef(false);
  const restored = useRef(false);
  const skipAutoScroll = useRef(false);
  const pendingScrollTop = useRef(0);
  const scrollPosition = useRef(0);

  useEffect(() => {
    if (demoState) return;
    let active = true;
    const auth = getSupabaseBrowserClient().auth;
    const applyUser = (nextUserId: string | null) => {
      if (!active) return;
      if (authResolved.current && activeUserId.current === nextUserId) return;
      const previousUserId = activeUserId.current;
      if (authResolved.current || nextUserId === null) clearAssistantSession(window.sessionStorage);
      authResolved.current = true;
      activeUserId.current = nextUserId;
      setUserId(nextUserId);
      if (nextUserId) {
        const saved = readAssistantSession(window.sessionStorage, nextUserId);
        const restoredTurns = saved?.turns ?? [];
        setTurns(restoredTurns);
        seq.current = restoredTurns.reduce((max, turn) => Math.max(max, turn.id), 0);
        setQuery(saved?.draft ?? "");
        pendingScrollTop.current = saved?.scrollTop ?? 0;
        scrollPosition.current = pendingScrollTop.current;
      } else {
        if (previousUserId) clearAssistantSession(window.sessionStorage);
        setTurns([]); setQuery(""); pendingScrollTop.current = 0; scrollPosition.current = 0;
      }
      restored.current = false;
      skipAutoScroll.current = true;
      setSessionReady(true);
    };

    const { data: authListener } = auth.onAuthStateChange((_event, session) => applyUser(session?.user.id ?? null));
    void auth.getSession().then(({ data }) => applyUser(data.session?.user.id ?? null)).catch(() => applyUser(null));
    void getForumSnapshot().then((next) => {
      if (!active) return;
      setSnapshot(next); setJoinedIds(new Set(next.joinedIds)); setFavoriteIds(new Set(next.favoriteIds));
    }).catch(() => { if (active) setSnapshotError(true); })
      .finally(() => { if (active) setSnapshotLoading(false); });
    return () => { active = false; authListener.subscription.unsubscribe(); };
  }, [demoState]);

  function persistSession(nextScroll = threadRef.current?.scrollTop ?? scrollPosition.current) {
    if (demoState) return;
    if (!userId || !sessionReady) return;
    const storedTurns: StoredAssistantTurn[] = turns.map((turn) => ({
      id: turn.id,
      query: turn.query,
      status: turn.status === "done" ? "done" : "error",
      message: turn.status === "loading"
        ? "Запрос прервался до получения ответа. Отправь его ещё раз, если он ещё актуален."
        : turn.message ?? "",
      errorCode: turn.errorCode,
      events: turn.status === "done" ? turn.events ?? [] : [],
    }));
    writeAssistantSession(window.sessionStorage, { ownerId: userId, turns: storedTurns, draft: query, scrollTop: nextScroll });
  }

  useEffect(() => { persistSession(); }, [turns, query, userId, sessionReady]);
  useEffect(() => {
    if (!sessionReady || snapshotLoading || restored.current || !threadRef.current) return;
    threadRef.current.scrollTop = pendingScrollTop.current;
    restored.current = true;
  }, [sessionReady, snapshotLoading, turns]);
  useEffect(() => {
    if (!sessionReady || snapshotLoading || !restored.current) return;
    if (skipAutoScroll.current) { skipAutoScroll.current = false; return; }
    threadRef.current?.scrollTo({ top: threadRef.current.scrollHeight, behavior: "smooth" });
  }, [turns]);
  useEffect(() => {
    const save = () => persistSession();
    window.addEventListener("pagehide", save);
    return () => window.removeEventListener("pagehide", save);
  });

  function onThreadScroll() {
    scrollPosition.current = threadRef.current?.scrollTop ?? 0;
    persistSession(scrollPosition.current);
  }

  async function submitQuery(value = query, retryId?: number) {
    if (demoState) return;
    const text = value.trim();
    if (!text || lock.current) return;
    lock.current = true; setBusy(true); setQuery("");
    const id = retryId ?? ++seq.current;
    setTurns((all) => retryId ? all.map((turn) => turn.id === id ? { ...turn, status: "loading", message: undefined } : turn) : [...all, { id, query: text, status: "loading" }]);
    try {
      const { data } = await getSupabaseBrowserClient().auth.getSession();
      const token = data.session?.access_token;
      if (!token) throw new AssistantApiError("unauthorized");
      const historyTurns = turns.filter((turn) => turn.id !== retryId && turn.status !== "loading");
      const history: AssistantConversationMessage[] = historyTurns.flatMap((turn) => [
        { role: "user" as const, content: turn.query },
        ...(turn.status === "done" && turn.message ? [{ role: "assistant" as const, content: turn.message }] : []),
      ]).slice(-8);
      let totalHistoryCharacters = 0;
      const boundedHistory = [...history].reverse().flatMap((turn) => {
        const content = Array.from(turn.content).slice(-500).join("");
        const length = Array.from(content).length;
        if (totalHistoryCharacters + length > 2_400) return [];
        totalHistoryCharacters += length;
        return [{ ...turn, content }];
      }).reverse();
      const excludeIds = [...new Set(turns.filter((turn) => turn.status === "done").flatMap((turn) => turn.events?.map((event) => event.id) ?? []))].slice(-60);
      const response = await fetch("/api/assistant/recommend", { method: "POST", cache: "no-store", headers: { "content-type": "application/json", authorization: `Bearer ${token}` }, body: JSON.stringify({ query: text, history: boundedHistory, exclude_ids: excludeIds }) });
      const payload = await response.json().catch(() => null) as (ApiReply & { error?: string; message?: string }) | null;
      if (!response.ok) throw makeAssistantApiError(payload, response.headers.get("retry-after"));
      if (!payload) throw new Error("Ответ помощника не удалось обработать. Попробуйте ещё раз.");
      const reply = parseAssistantApiReply(payload);
      const nextSnapshot = await getForumSnapshot().catch(() => snapshot);
      if (nextSnapshot) { setSnapshot(nextSnapshot); setJoinedIds(new Set(nextSnapshot.joinedIds)); setFavoriteIds(new Set(nextSnapshot.favoriteIds)); }
      setTurns((all) => all.map((turn) => turn.id === id ? { ...turn, status: "done", message: reply.message, events: reply.recommendations.map((item) => ({ id: item.event.invitation_id, reason: item.reason })) } : turn));
    } catch (error) {
      const message = error instanceof Error ? error.message : "Не удалось получить ответ помощника. Попробуйте позже.";
      const errorCode = error instanceof AssistantApiError ? error.code : "unknown";
      setTurns((all) => all.map((turn) => turn.id === id ? { ...turn, status: "error", message, errorCode } : turn));
    } finally { lock.current = false; setBusy(false); }
  }
  function onSubmit(event: FormEvent) { event.preventDefault(); void submitQuery(); }
  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) { if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); void submitQuery(); } }
  async function toggle(id: string, kind: "participation" | "favorite") {
    if (demoState) return;
    if (actionBusy.has(`${kind}:${id}`)) return;
    if (!snapshot?.profile) { router.push("/login"); return; }
    setActionError("");
    const key = `${kind}:${id}`; setActionBusy((s) => new Set(s).add(key));
    try {
      if (kind === "participation") { if (joinedIds.has(id)) await cancelParticipation(id); else await joinInvitation(id); const next = await getForumSnapshot(); setSnapshot(next); setJoinedIds(new Set(next.joinedIds)); }
      else { if (favoriteIds.has(id)) await removeFavorite(id); else await addFavorite(id); setFavoriteIds((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; }); }
    } catch (error) { setActionError(invitationErrorMessage(error, "Не удалось изменить действие. Попробуйте ещё раз.")); }
    finally { setActionBusy((s) => { const n = new Set(s); n.delete(key); return n; }); }
  }

  return <section className="assistant-page" aria-labelledby="assistant-title" data-demo-state={previewState}>
    <header className="assistant-heading"><h1 id="assistant-title" className="type-heading">ПОМОЩНИК<br />РАДИ</h1><span className="assistant-cat-frame" aria-hidden="true"><Image className="assistant-cat" src="/assistant/metal-cat.png" width={154} height={128} alt="" priority /></span></header>
    <div ref={threadRef} onScroll={onThreadScroll} className={`assistant-thread${turns.length ? " has-turns" : ""}`} aria-live="polite">
      {actionError ? <p className="assistant-action-error" role="alert">{actionError}</p> : null}
      {!turns.length ? <div className="assistant-welcome">
        <div className="assistant-bubble assistant-bubble--welcome">Привет! Я твой помощник Ради. Помогу найти мероприятия и компанию по твоим интересам. Чего хочется сегодня?</div>
        <div className="assistant-suggestions">{SUGGESTIONS.map((item) => <button key={item} type="button" onClick={() => setQuery(item)}>{item}</button>)}</div>
      </div> : turns.map((turn) => <div className="assistant-turn" key={turn.id}>
        {turn.query ? <div className="assistant-bubble assistant-bubble--user">{turn.query}</div> : null}
        <div className={`assistant-bubble assistant-bubble--reply${turn.status === "error" ? " is-error" : ""}`}>
          {turn.status === "loading" ? <span role="status">Ради подбирает мероприятия…</span> : <>{turn.message}{turn.status === "error" ? turn.errorCode === "unauthorized" ? <Link className="assistant-login-action" href="/login">Войти</Link> : <button type="button" onClick={() => demoState ? (setPreviewState("loading"), setTurns([{ id: turn.id, query: "", status: "loading" }])) : void submitQuery(turn.query, turn.id)}>Повторить</button> : null}</>}
        </div>
        {turn.status === "done" && turn.events?.length ? snapshotError && !snapshot ? <p role="status">Не удалось загрузить карточки мероприятий.</p> : turn.events.map((result) => {
          const invitation = snapshot?.invitations.find((item) => item.id === result.id);
          if (!invitation) return <p className="assistant-card-missing" key={result.id}>Карточка мероприятия сейчас недоступна.</p>;
          return <div className="assistant-recommendation" key={result.id}><p>{result.reason}</p><EventCard invitation={invitation} joined={joinedIds.has(invitation.id)} onToggleParticipation={(eventId) => void toggle(eventId, "participation")} busy={actionBusy.has(`participation:${invitation.id}`)} isFavorite={favoriteIds.has(invitation.id)} favoriteBusy={actionBusy.has(`favorite:${invitation.id}`)} onToggleFavorite={(eventId) => void toggle(eventId, "favorite")} /></div>;
        }) : null}
      </div>)}
      <div ref={endRef} />
      {snapshotError ? <p className="assistant-auth-note"><Link href="/login">Войти</Link>, чтобы использовать действия карточек.</p> : null}
    </div>
    <form className="assistant-composer" onSubmit={onSubmit}>
      <label className="sr-only" htmlFor="assistant-query">Куда пойдем?</label>
      <textarea id="assistant-query" value={query} onChange={(e) => setQuery(e.target.value.slice(0, 500))} onKeyDown={onKeyDown} maxLength={500} rows={1} placeholder="Куда пойдем?" disabled={busy || Boolean(demoState)} />
      <button type="submit" aria-label="Отправить запрос" disabled={busy || Boolean(demoState) || !query.trim()}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 19V5M5 12l7-7 7 7" /></svg></button>
    </form>
  </section>;
}
