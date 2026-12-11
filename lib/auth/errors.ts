type AuthFlow = "login" | "register" | "confirm" | "resend" | "forgot" | "reset";

export function authErrorMessage(error: unknown, flow: AuthFlow): string {
  const candidate = error as { message?: unknown; code?: unknown; status?: unknown };
  const message = typeof candidate?.message === "string" ? candidate.message : "";
  const code = typeof candidate?.code === "string" ? candidate.code : "";
  const detail = `${message} ${code}`.toLocaleLowerCase("ru-RU");

  if (flow === "login") {
    if (detail.includes("email not confirmed")) {
      return "Сначала подтвердите электронную почту. Можно отправить письмо ещё раз.";
    }
    return "Не удалось войти. Проверьте почту и пароль.";
  }

  if (flow === "register") {
    if (detail.includes("profiles_username_lower_uidx") || detail.includes("duplicate key")) {
      return "Это имя пользователя уже занято.";
    }
    if (detail.includes("profiles_username_format_check") || detail.includes("username")) {
      return "Проверьте имя: нужны 3–24 буквы, цифры или подчёркивания.";
    }
    if (detail.includes("already registered") || detail.includes("user already registered")) {
      return "Эта почта уже зарегистрирована. Войдите или восстановите пароль.";
    }
    if (detail.includes("password")) {
      return "Пароль не прошёл проверку Supabase Auth. Проверьте требования к паролю.";
    }
    return "Не удалось создать аккаунт. Проверьте данные и попробуйте ещё раз.";
  }

  if (flow === "confirm") {
    return "Ссылка недействительна или уже использована. Запросите письмо повторно.";
  }
  if (flow === "resend") {
    return "Не удалось отправить письмо. Проверьте адрес и повторите попытку позже.";
  }
  if (flow === "forgot") {
    return "Не удалось отправить письмо. Проверьте адрес и попробуйте ещё раз.";
  }
  if (flow === "reset") {
    if (detail.includes("password")) {
      return "Пароль не прошёл проверку Supabase Auth. Проверьте требования к паролю.";
    }
    return "Не удалось сохранить пароль. Откройте свежую ссылку из письма.";
  }

  return "Что-то пошло не так. Попробуйте ещё раз.";
}
