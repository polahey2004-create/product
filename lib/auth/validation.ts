export type AuthFormName = "login" | "register" | "forgot" | "reset";
export type AuthField = "username" | "email" | "password" | "passwordConfirm";
export type AuthErrors = Partial<Record<AuthField, string>>;

const usernamePattern = /^[A-Za-zА-Яа-яЁё][A-Za-zА-Яа-яЁё0-9_]{2,23}$/;
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/u;

export function normalizeUsername(value: string): string {
  return value.trim().replace(/^@/u, "");
}

export function validateAuthForm(
  form: AuthFormName,
  values: Partial<Record<AuthField, string>>,
): AuthErrors {
  const errors: AuthErrors = {};
  const email = values.email?.trim() ?? "";
  const password = values.password ?? "";

  if (form === "register") {
    const username = normalizeUsername(values.username ?? "");
    if (!username) errors.username = "Введите имя пользователя.";
    else if (!usernamePattern.test(username)) {
      errors.username = "3–24 символа: буквы, цифры и _. Начните с буквы.";
    }
  }

  if (form !== "reset") {
    if (!email) errors.email = "Введите электронную почту.";
    else if (!emailPattern.test(email)) {
      errors.email = "Проверьте формат электронной почты.";
    }
  }

  if (form === "login" && !password) {
    errors.password = "Введите пароль.";
  }

  if (form === "register" || form === "reset") {
    if (password.length < 8) {
      errors.password = "Пароль должен содержать не менее 8 символов.";
    }
    if (values.passwordConfirm !== password) {
      errors.passwordConfirm = "Пароли не совпадают.";
    }
  }

  return errors;
}
