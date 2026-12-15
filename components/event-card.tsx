import Image from "next/image";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import type { Invitation } from "@/lib/invitations/types";
import { keepRussianShortWordsTogether } from "@/lib/russian-typography";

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
  showParticipation = true,
  showFavoriteInDemo = false,
  favoriteDisabled = false,
  onDelete,
  isFavorite = false,
  favoriteBusy = false,
  onToggleFavorite,
}: {
  invitation: Invitation;
  joined: boolean;
  onToggleParticipation: (invitationId: string) => void | Promise<void>;
  busy?: boolean;
  demo?: boolean;
  showParticipation?: boolean;
  showFavoriteInDemo?: boolean;
  favoriteDisabled?: boolean;
  onDelete?: (invitationId: string) => void;
  isFavorite?: boolean;
  favoriteBusy?: boolean;
  onToggleFavorite?: (invitationId: string) => void | Promise<void>;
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
          <Image className="invitation-card__avatar" src="/forum/avatar.svg" width={24} height={24} alt="" aria-hidden="true" />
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

        {showParticipation && !invitation.isMine ? (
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
        {onToggleFavorite && (!demo || showFavoriteInDemo) ? (
          <button
            className={`invitation-card__favorite${isFavorite ? " is-favorite" : ""}`}
            type="button"
            aria-label={`${isFavorite ? "Убрать из избранного" : "Добавить в избранное"}: ${displayTitle}`}
            aria-pressed={isFavorite}
            title={isFavorite ? "Убрать из избранного" : "Добавить в избранное"}
            disabled={demo || favoriteDisabled || favoriteBusy}
            onClick={() => void onToggleFavorite(invitation.id)}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M20.8 4.7a5.5 5.5 0 0 0-7.8 0L12 5.8l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8l1.1 1.1L12 21l7.8-7.4 1.1-1.1a5.5 5.5 0 0 0-.1-7.8Z" />
            </svg>
          </button>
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
