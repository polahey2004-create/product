import { describe, expect, it } from "vitest";
import { normalizeUsername, validateAuthForm } from "@/lib/auth/validation";
import { authErrorMessage } from "@/lib/auth/errors";

describe("auth form validation", () => {
  it("accepts a Cyrillic username and optional leading @", () => {
    expect(normalizeUsername("  @РадарТест_7  ")).toBe("РадарТест_7");
    expect(validateAuthForm("register", {
      username: "@РадарТест_7",
      email: "student_test@example.invalid",
      password: "RadarPass8",
      passwordConfirm: "RadarPass8",
    })).toEqual({});
  });

  it.each(["", "ab", "7abc", "a b", "a/b", "this_username_is_far_too_long"]) (
    "rejects malformed username %j",
    (username) => {
      expect(validateAuthForm("register", {
        username,
        email: "student_test@example.invalid",
        password: "RadarPass8",
        passwordConfirm: "RadarPass8",
      }).username).toBeTruthy();
    },
  );

  it("reports empty and malformed email values", () => {
    expect(validateAuthForm("forgot", { email: "" }).email).toBe("Введите электронную почту.");
    expect(validateAuthForm("login", { email: "not-an-email", password: "secret" }).email)
      .toBe("Проверьте формат электронной почты.");
  });

  it("requires a strong enough password and matching confirmation", () => {
    const errors = validateAuthForm("register", {
      username: "radar_test",
      email: "student_test@example.invalid",
      password: "short",
      passwordConfirm: "different",
    });
    expect(errors.password).toContain("8 символов");
    expect(errors.passwordConfirm).toBe("Пароли не совпадают.");
  });

  it("requires a password for login and permits recovery to validate without email", () => {
    expect(validateAuthForm("login", { email: "student_test@example.invalid" }).password).toBeTruthy();
    expect(validateAuthForm("reset", {
      password: "NewRadarPass8",
      passwordConfirm: "NewRadarPass8",
    })).toEqual({});
  });
});

describe("safe auth error messages", () => {
  it("maps the server-side case-insensitive username conflict", () => {
    expect(authErrorMessage({ message: "duplicate key profiles_username_lower_uidx" }, "register"))
      .toBe("Это имя пользователя уже занято.");
  });

  it("does not reveal whether a recovery email exists", () => {
    expect(authErrorMessage({ message: "user not found" }, "forgot"))
      .toBe("Не удалось отправить письмо. Проверьте адрес и попробуйте ещё раз.");
  });
});
