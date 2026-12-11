import Link from "next/link";
import { AuthBrand, AuthShell } from "@/components/auth/auth-ui";

export default function WelcomePage() {
  return (
    <AuthShell className="auth-content--welcome">
      <div className="auth-welcome">
        <AuthBrand />
        <div className="auth-welcome__actions">
          <Link className="auth-submit" href="/login">Войти</Link>
          <Link className="auth-welcome__register" href="/register">
            Создать аккаунт
          </Link>
        </div>
      </div>
    </AuthShell>
  );
}
