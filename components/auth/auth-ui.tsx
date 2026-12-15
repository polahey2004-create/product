"use client";

import Link from "next/link";
import { useEffect, useState, type InputHTMLAttributes, type ReactNode } from "react";

type DemoState = "loading" | "success" | "error";

export function DemoStateNotice() {
  const [state, setState] = useState<DemoState | null>(null);

  useEffect(() => {
    const value = new URLSearchParams(window.location.search).get("demo");
    if (value === "loading" || value === "success" || value === "error") {
      setState(value);
    }
  }, []);

  if (!state) return null;

  const labels: Record<DemoState, string> = {
    loading: "Предпросмотр состояния загрузки",
    success: "Предпросмотр состояния успеха",
    error: "Предпросмотр состояния ошибки",
  };

  return (
    <p className="auth-demo-note" role="note">
      {labels[state]}. Это только визуальный пример: вход и другие действия по-прежнему
      обрабатывает Supabase Auth.
    </p>
  );
}

export function AuthShell({
  children,
  backHref,
  navTitle,
  backLabel = "Вернуться на предыдущий экран",
  className = "",
}: {
  children: ReactNode;
  backHref?: string;
  navTitle?: string;
  backLabel?: string;
  className?: string;
}) {
  return (
    <main className={`auth-page${navTitle ? " auth-page--with-header" : ""}`}>
      {navTitle ? (
        <div className="auth-topbar">
          {backHref ? (
            <Link className="auth-topbar__back" href={backHref} aria-label={backLabel}>
              <img src="/auth/back-arrow.svg" alt="" aria-hidden="true" />
            </Link>
          ) : <span aria-hidden="true" />}
          <h1>{navTitle}</h1>
          <span aria-hidden="true" />
        </div>
      ) : null}
      <section className={`auth-content ${className}`}>
        <DemoStateNotice />
        {children}
      </section>
    </main>
  );
}

export function AuthBrand({ compact = false }: { compact?: boolean }) {
  return (
    <div className={compact ? "auth-brand auth-brand--compact" : "auth-brand"}>
      <Link href="/welcome" className="auth-brand__wordmark" aria-label="Радар — на заставку">
        РАДАР
      </Link>
      <p>Найди мероприятия, компанию и друзей</p>
    </div>
  );
}

export function AuthHeading({ children }: { children: ReactNode }) {
  return <h1 className="auth-heading type-heading">{children}</h1>;
}

export function AuthMessage({
  children,
  variant = "error",
}: {
  children?: ReactNode;
  variant?: "error" | "success" | "neutral";
}) {
  if (!children) return null;
  return (
    <p className={`auth-message auth-message--${variant}`} role={variant === "error" ? "alert" : "status"}>
      {children}
    </p>
  );
}

export function AuthField({
  id,
  label,
  error,
  hint,
  className = "",
  ...props
}: InputHTMLAttributes<HTMLInputElement> & {
  id: string;
  label: string;
  error?: string;
  hint?: string;
}) {
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;

  return (
    <div className={`auth-field ${className}`}>
      <label className="auth-field__label" htmlFor={id}>{label}</label>
      <input
        {...props}
        id={id}
        aria-invalid={Boolean(error)}
        aria-describedby={[hintId, errorId].filter(Boolean).join(" ") || undefined}
        className="auth-input"
      />
      {hint ? <span className="auth-field__hint" id={hintId}>{hint}</span> : null}
      {error ? <span className="auth-field__error" id={errorId}>{error}</span> : null}
    </div>
  );
}

export function PasswordField({
  id,
  label,
  error,
  hint,
  placeholder,
  value,
  onChange,
  autoComplete,
}: {
  id: string;
  label: string;
  error?: string;
  hint?: string;
  placeholder: string;
  value: string;
  onChange: InputHTMLAttributes<HTMLInputElement>["onChange"];
  autoComplete: string;
}) {
  const [visible, setVisible] = useState(false);
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;

  return (
    <div className="auth-field">
      <label className="auth-field__label" htmlFor={id}>{label}</label>
      <div className="auth-password-wrap">
        <input
          id={id}
          type={visible ? "text" : "password"}
          value={value}
          onChange={onChange}
          autoComplete={autoComplete}
          placeholder={placeholder}
          aria-invalid={Boolean(error)}
          aria-describedby={[hintId, errorId].filter(Boolean).join(" ") || undefined}
          className="auth-input auth-input--password"
        />
        <button
          className="auth-password-toggle"
          type="button"
          onClick={() => setVisible((previous) => !previous)}
          aria-label={visible ? "Скрыть пароль" : "Показать пароль"}
          aria-pressed={visible}
        >
          <img src={visible ? "/auth/eye-open.svg" : "/auth/eye-closed.svg"} alt="" aria-hidden="true" width="24" height="24" />
        </button>
      </div>
      {hint ? <span className="auth-field__hint" id={hintId}>{hint}</span> : null}
      {error ? <span className="auth-field__error" id={errorId}>{error}</span> : null}
    </div>
  );
}

export function AuthSubmit({
  children,
  loading,
}: {
  children: ReactNode;
  loading: boolean;
}) {
  return (
    <button className="auth-submit" type="submit" disabled={loading} aria-busy={loading}>
      {loading ? <span className="auth-spinner" aria-hidden="true" /> : null}
      <span>{loading ? "Подождите…" : children}</span>
    </button>
  );
}

export function AuthFooter({ children }: { children: ReactNode }) {
  return <p className="auth-footer">{children}</p>;
}

export function AuthIllustration({
  src,
  alt,
}: {
  src: string;
  alt: string;
}) {
  return <img className="auth-illustration" src={src} alt={alt} />;
}
