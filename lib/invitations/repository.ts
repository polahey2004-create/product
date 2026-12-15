import { getSupabaseBrowserClient } from "@/lib/supabase/browser";
import { isAuthSessionMissingError } from "@supabase/supabase-js";
import type {
  ForumSnapshot,
  Invitation,
  InvitationFeedRow,
  InvitationInput,
  InvitationProfile,
  InvitationTableRow,
  MyInvitationRow,
} from "./types";

function displayDate(value: string) {
  const date = new Date(value);
  return new Intl.DateTimeFormat("ru-RU", {
    weekday: "long",
    day: "numeric",
    month: "long",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

function compactDate(value: string) {
  return new Intl.DateTimeFormat("ru-RU", {
    weekday: "short",
    day: "2-digit",
    month: "short",
  })
    .format(new Date(value))
    .replaceAll(".", "")
    .toLocaleUpperCase("ru-RU");
}

function mapFeedRow(row: InvitationFeedRow): Invitation {
  return {
    id: row.invitation_id,
    title: row.title,
    category: row.category,
    description: row.description,
    eventAt: row.event_at,
    dateTime: displayDate(row.event_at),
    dateLabel: compactDate(row.event_at),
    location: row.location,
    authorUsername: row.author_username,
    authorHandle: `@${row.author_username}`,
    authorAvatarUrl: row.author_avatar_url,
    participantCount: Number(row.participant_count),
    maxParticipants: row.max_participants,
    status: row.status,
  };
}

function mapTableRow(row: InvitationTableRow, username: string): Invitation {
  return {
    id: row.id,
    title: row.title,
    category: row.category,
    description: row.description,
    eventAt: row.event_at,
    dateTime: displayDate(row.event_at),
    dateLabel: compactDate(row.event_at),
    location: row.location,
    authorUsername: username,
    authorHandle: `@${username}`,
    authorAvatarUrl: null,
    participantCount: 0,
    maxParticipants: row.max_participants,
    status: row.status,
    isMine: true,
  };
}

function throwDataError(error: { message: string }): never {
  throw new Error(error.message || "Не удалось выполнить запрос к хранилищу приглашений.");
}

export function invitationErrorMessage(error: unknown, fallback = "Не удалось выполнить действие. Попробуйте ещё раз.") {
  const message = error instanceof Error ? error.message.toLocaleLowerCase("ru-RU") : "";
  if (message.includes("свободных мест") || message.includes("capacity")) return "Свободных мест больше нет.";
  if (message.includes("уже записаны") || message.includes("duplicate") || message.includes("23505")) return "Вы уже записаны на это мероприятие.";
  if (message.includes("автор приглашения") || message.includes("not_author")) return "Автор не может записаться на своё мероприятие.";
  if (message.includes("row-level security") || message.includes("permission denied") || message.includes("42501")) return "У вас нет прав для этого действия.";
  if (message.includes("check constraint") || message.includes("23514")) return "Проверьте обязательные поля и количество участников.";
  return fallback;
}

export async function getCurrentProfile(supabase = getSupabaseBrowserClient()) {
  const { data: userData, error: userError } = await supabase.auth.getUser();
  if (isAuthSessionMissingError(userError)) return null;
  if (userError) throwDataError(userError);
  if (!userData.user) return null;

  const [{ data: profileData, error: profileError }, { data: role, error: roleError }] = await Promise.all([
    supabase
      .from("profiles")
      .select("id, username, avatar_url")
      .eq("id", userData.user.id)
      .maybeSingle(),
    supabase.rpc("current_app_role"),
  ]);
  if (profileError) throwDataError(profileError);
  if (roleError) throwDataError(roleError);
  if (!profileData) return null;

  return {
    id: profileData.id as string,
    username: profileData.username as string,
    avatarUrl: profileData.avatar_url as string | null,
    role: (role === "user" || role === "moderator" ? role : null) as InvitationProfile["role"],
  } satisfies InvitationProfile;
}

async function getFeed() {
  const response = await fetch("/api/invitations/feed", { cache: "no-store" });
  if (!response.ok) throw new Error("Не удалось загрузить публичную ленту приглашений.");
  const data = (await response.json()) as InvitationFeedRow[] | null;
  if (data !== null && !Array.isArray(data)) {
    throw new Error("Сервер вернул некорректный формат публичной ленты.");
  }
  return (data ?? []).map(mapFeedRow);
}

async function getJoinedIds() {
  const { data, error } = await getSupabaseBrowserClient()
    .from("participations")
    .select("invitation_id");
  if (error) throwDataError(error);
  return [...new Set((data ?? []).map((row) => row.invitation_id as string))];
}

async function getOwnedIds(): Promise<string[]> {
  const { data, error } = await getSupabaseBrowserClient().rpc("get_my_invitations");
  if (error) throwDataError(error);
  return [...new Set(((data ?? []) as unknown as MyInvitationRow[]).map((row) => row.invitation_id))];
}

async function getFavoriteIds(): Promise<string[]> {
  const { data, error } = await getSupabaseBrowserClient()
    .from("favorites")
    .select("invitation_id");
  if (error) throwDataError(error);
  return [...new Set((data ?? []).map((row) => row.invitation_id as string))];
}

export async function getForumSnapshot(): Promise<ForumSnapshot> {
  const [invitations, profile] = await Promise.all([getFeed(), getCurrentProfile()]);
  const [joinedIds, favoriteIds, ownedIds] = profile
    ? await Promise.all([
        getJoinedIds(),
        getFavoriteIds(),
        getOwnedIds().catch((): string[] => []),
      ])
    : [[], [], []];
  return { invitations, joinedIds, favoriteIds, profile, ownedIds };
}

export async function addFavorite(invitationId: string) {
  const { error } = await getSupabaseBrowserClient()
    .from("favorites")
    .insert({ invitation_id: invitationId });
  if (error && error.code !== "23505") throwDataError(error);
}

export async function removeFavorite(invitationId: string) {
  const { error } = await getSupabaseBrowserClient()
    .from("favorites")
    .delete()
    .eq("invitation_id", invitationId);
  if (error) throwDataError(error);
}

export async function getInvitation(id: string) {
  const supabase = getSupabaseBrowserClient();
  const [feed, profile] = await Promise.all([getFeed(), getCurrentProfile(supabase)]);
  const published = feed.find((invitation) => invitation.id === id);
  if (published) {
    if (!profile) return { invitation: published, profile };
    const ownedIds: string[] = await getOwnedIds().catch((): string[] => []);
    return { invitation: { ...published, isMine: ownedIds.includes(id) }, profile };
  }

  if (!profile) return { invitation: null, profile: null };
  const { data, error } = await supabase
    .from("invitations")
    .select("id, title, description, category, event_at, location, max_participants, status, created_at, updated_at")
    .eq("id", id)
    .eq("status", "draft")
    .maybeSingle();
  if (error) throwDataError(error);
  return {
    invitation: data ? mapTableRow(data as InvitationTableRow, profile.username) : null,
    profile,
  };
}

export async function getMyInvitations() {
  const { data, error } = await getSupabaseBrowserClient().rpc("get_my_invitations");
  if (error) throwDataError(error);
  return ((data ?? []) as unknown as MyInvitationRow[])
    .map((row) => ({ ...mapFeedRow(row), isMine: true }))
    .sort((a, b) => Date.parse(a.eventAt) - Date.parse(b.eventAt));
}

export async function getParticipations() {
  const { data, error } = await getSupabaseBrowserClient()
    .from("participations")
    .select("invitation_id, created_at");
  if (error) throwDataError(error);
  return (data ?? []).map((row) => ({
    invitationId: row.invitation_id as string,
    createdAt: row.created_at as string,
  }));
}

export async function createInvitation(input: InvitationInput) {
  const { data, error } = await getSupabaseBrowserClient()
    .from("invitations")
    .insert({
      title: input.title,
      description: input.description,
      category: input.category,
      event_at: input.eventAt,
      location: input.location,
      max_participants: input.maxParticipants,
      status: input.status,
    })
    .select("id")
    .single();
  if (error) throwDataError(error);
  return data.id as string;
}

export async function updateInvitation(id: string, input: InvitationInput) {
  const { data, error } = await getSupabaseBrowserClient()
    .from("invitations")
    .update({
      title: input.title,
      description: input.description,
      category: input.category,
      event_at: input.eventAt,
      location: input.location,
      max_participants: input.maxParticipants,
      status: input.status,
    })
    .eq("id", id)
    .select("id")
    .maybeSingle();
  if (error) throwDataError(error);
  if (!data) throw new Error("У вас нет прав для изменения этого приглашения.");
}

export async function deleteInvitation(id: string) {
  const { data, error } = await getSupabaseBrowserClient()
    .from("invitations")
    .delete()
    .eq("id", id)
    .select("id")
    .maybeSingle();
  if (error) throwDataError(error);
  if (!data) throw new Error("У вас нет прав для удаления этого приглашения.");
}

export async function joinInvitation(id: string) {
  const { error } = await getSupabaseBrowserClient().rpc("join_invitation", {
    p_invitation_id: id,
  });
  if (error) throwDataError(error);
}

export async function cancelParticipation(id: string) {
  const { error } = await getSupabaseBrowserClient()
    .from("participations")
    .delete()
    .eq("invitation_id", id);
  if (error) throwDataError(error);
}

export async function deleteInvitationAsModeratorOrOwner(id: string) {
  return deleteInvitation(id);
}
