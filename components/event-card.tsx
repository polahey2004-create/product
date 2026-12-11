import type { Invitation } from "@/lib/demo-invitations";

export function EventCard({ invitation }: { invitation: Invitation }) {
  return (
    <article className="flex min-w-0 flex-col rounded-card border border-line bg-gradient-to-br from-surface via-surface to-muted p-5 shadow-card sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className="rounded-control border border-line bg-muted px-3 py-1 text-caption font-medium text-primary">
          {invitation.category}
        </span>
        <span className="text-caption text-secondary">
          {invitation.dateTime}
        </span>
      </div>
      <h3 className="type-heading mt-5 break-words text-event-title-mobile sm:text-title">
        {invitation.title}
      </h3>
      <p className="mt-3 text-body text-secondary">{invitation.description}</p>
      <div className="mt-6 border-t border-line pt-4">
        <p className="text-caption text-secondary">Место</p>
        <p className="mt-1 break-words text-body">{invitation.location}</p>
      </div>
    </article>
  );
}
