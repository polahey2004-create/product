import Link from "next/link";
import { Button } from "@/components/ui/button";
import type { Invitation } from "@/lib/invitations/types";
import { keepRussianShortWordsTogether } from "@/lib/russian-typography";

function ProfileIcon() {
  return (
    <svg
      aria-hidden="true"
      className="invitation-card__avatar"
      viewBox="0 0 40 40"
      fill="none"
    >
      <circle cx="20" cy="20" r="18" stroke="currentColor" />
      <circle cx="20" cy="14" r="6" fill="currentColor" />
      <path d="M8 32c1.7-5.3 6.3-8 12-8s10.3 2.7 12 8" fill="currentColor" />
    </svg>
  );
}

function ParticipantIcon() {
  return (
    <svg
      aria-hidden="true"
      className="invitation-card__detail-icon"
      viewBox="0 0 24 24"
      fill="currentColor"
    >
      <circle cx="12" cy="8" r="4" />
      <path d="M4 21c.2-4.1 3.3-7 8-7s7.8 2.9 8 7H4Z" />
    </svg>
  );
}

function LocationIcon() {
  return (
    <svg
      aria-hidden="true"
      className="invitation-card__detail-icon"
      viewBox="0 0 24 24"
      fill="currentColor"
    >
      <path d="M12 2.5a7 7 0 0 0-7 7c0 5 7 12 7 12s7-7 7-12a7 7 0 0 0-7-7Zm0 9.5a2.5 2.5 0 1 1 0-5 2.5 2.5 0 0 1 0 5Z" />
    </svg>
  );
}

export function EventCard({
  invitation,
  joined,
  onToggleParticipation,
  busy = false,
  demo = false,
  onDelete,
}: {
  invitation: Invitation;
  joined: boolean;
  onToggleParticipation: (invitationId: string) => void | Promise<void>;
  busy?: boolean;
  demo?: boolean;
  onDelete?: (invitationId: string) => void;
}) {
  const participantCount = invitation.participantCount;
  const isFull = participantCount >= invitation.maxParticipants;
  const displayTitle = keepRussianShortWordsTogether(invitation.title);

  return (
    <article
      aria-labelledby={`invitation-title-${invitation.id}`}
      className="invitation-card"
      data-category={invitation.category}
    >
      <div className="invitation-card__header">
        <div className="invitation-card__author">
          <ProfileIcon />
          <span>{invitation.authorHandle}</span>
        </div>
        <span className="invitation-card__date" aria-label={invitation.dateTime}>
          {invitation.dateLabel}
        </span>
      </div>

      <h3
        id={`invitation-title-${invitation.id}`}
        className="type-heading invitation-card__title text-event-title-mobile sm:text-title"
      >
        <Link
          className="invitation-card__title-link"
          href={`/invitations/${encodeURIComponent(invitation.id)}${demo ? "?demo=success" : ""}`}
        >
          {displayTitle}
        </Link>
      </h3>

      <div className="invitation-card__footer">
        <div className="invitation-card__details">
          <div className="invitation-card__detail">
            <ParticipantIcon />
            <span
              className="invitation-card__participants"
              aria-live="polite"
              aria-label={`Участники: ${participantCount} из ${invitation.maxParticipants}`}
            >
              {participantCount}/{invitation.maxParticipants}
            </span>
          </div>
          <div className="invitation-card__detail">
            <LocationIcon />
            <span className="invitation-card__location">
              {keepRussianShortWordsTogether(invitation.location)}
            </span>
          </div>
        </div>

        {!invitation.isMine ? (
          <Button
            type="button"
            variant={joined ? "joined" : "default"}
            size="compact"
            className="invitation-action"
            aria-pressed={joined}
            aria-label={demo ? `Демо-просмотр: ${displayTitle}` : `${joined ? "Отменить участие" : "Присоединиться"}: ${displayTitle}`}
            data-joined={joined}
            loading={busy}
            disabled={demo || (isFull && !joined)}
            onClick={() => onToggleParticipation(invitation.id)}
          >
            {demo ? "Демо" : joined ? "Не пойду" : isFull ? "Мест нет" : "Пойду!"}
          </Button>
        ) : null}
      </div>
      {onDelete ? (
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="invitation-card__delete"
          onClick={() => onDelete(invitation.id)}
        >
          Удалить
        </Button>
      ) : null}
    </article>
  );
}
