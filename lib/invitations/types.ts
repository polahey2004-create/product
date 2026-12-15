export type InvitationStatus = "draft" | "published";

export interface Invitation {
  id: string;
  title: string;
  category: string;
  description: string | null;
  eventAt: string;
  dateTime: string;
  dateLabel: string;
  location: string;
  authorUsername: string;
  authorHandle: string;
  authorAvatarUrl: string | null;
  participantCount: number;
  maxParticipants: number;
  status: InvitationStatus;
  isMine?: boolean;
}

export interface InvitationInput {
  title: string;
  description: string | null;
  category: string;
  eventAt: string;
  location: string;
  maxParticipants: number;
  status: InvitationStatus;
}

export interface InvitationProfile {
  id: string;
  username: string;
  avatarUrl: string | null;
  role: "user" | "moderator" | null;
}

export interface ForumSnapshot {
  invitations: Invitation[];
  joinedIds: string[];
  favoriteIds: string[];
  profile: InvitationProfile | null;
  ownedIds: string[];
}

export type InvitationFeedRow = {
  invitation_id: string;
  title: string;
  description: string | null;
  category: string;
  event_at: string;
  location: string;
  max_participants: number;
  status: InvitationStatus;
  created_at: string;
  updated_at: string;
  author_username: string;
  author_avatar_url: string | null;
  participant_count: number | string;
};

export type MyInvitationRow = InvitationFeedRow;

export type InvitationTableRow = {
  id: string;
  title: string;
  description: string | null;
  category: string;
  event_at: string;
  location: string;
  max_participants: number;
  status: InvitationStatus;
  created_at: string;
  updated_at: string;
};
