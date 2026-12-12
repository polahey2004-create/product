import Link from "next/link";
import { Button } from "@/components/ui/button";
import { keepRussianShortWordsTogether } from "@/lib/russian-typography";

export function InvitationPage({
  children,
  className = "",
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <main className={`radar-page ${className}`}>
      <div className="radar-page__inner">{children}</div>
    </main>
  );
}

export function PageLinks({
  backHref = "/",
  backLabel = "К форуму",
  children,
}: {
  backHref?: string;
  backLabel?: string;
  children?: React.ReactNode;
}) {
  return (
    <nav className="radar-context-links" aria-label="Действия страницы">
      <Link className="radar-text-link" href={backHref}>{backLabel}</Link>
      {children}
    </nav>
  );
}

export function DemoNotice({ children = "Демонстрационный режим: данные не отправляются." }: { children?: string }) {
  return <p className="radar-demo-note" role="note">{children}</p>;
}

export function StatusPanel({
  title,
  children,
  variant = "neutral",
  action,
}: {
  title: string;
  children?: React.ReactNode;
  variant?: "neutral" | "error" | "success";
  action?: React.ReactNode;
}) {
  return (
    <section className={`radar-status radar-status--${variant}`} role={variant === "error" ? "alert" : "status"}>
      <h2 className="type-heading text-title">{keepRussianShortWordsTogether(title)}</h2>
      {children ? <p className="radar-status__copy">{children}</p> : null}
      {action ? <div className="radar-status__action">{action}</div> : null}
    </section>
  );
}

export function CreateInvitationLink({ href = "/invitations/new" }: { href?: string }) {
  return (
    <Button asChild>
      <Link href={href}>Создать приглашение</Link>
    </Button>
  );
}
