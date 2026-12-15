import { expect, test } from "vitest";
import { keepRussianShortWordsTogether } from "@/lib/russian-typography";

test("keeps lowercase and uppercase Russian prepositions and conjunctions with the next word", () => {
  expect(keepRussianShortWordsTogether("в парке и у реки")).toBe(
    "в\u00a0парке и\u00a0у\u00a0реки",
  );
  expect(
    keepRussianShortWordsTogether("ПРОБЕЖКА И КОФЕ В ПАРКЕ ДЛЯ НАЧИНАЮЩИХ"),
  ).toBe("ПРОБЕЖКА И\u00a0КОФЕ В\u00a0ПАРКЕ ДЛЯ\u00a0НАЧИНАЮЩИХ");
});

test("handles inflected forms, punctuation, and several short words in one phrase", () => {
  expect(
    keepRussianShortWordsTogether("Джаз, для начинающих: музыка из-за океана"),
  ).toBe("Джаз, для\u00a0начинающих: музыка из-за\u00a0океана");
  expect(keepRussianShortWordsTogether("Кафе: кофе со сливками и у реки")).toBe(
    "Кафе: кофе со\u00a0сливками и\u00a0у\u00a0реки",
  );
});

test("does not replace short letter sequences inside longer words", () => {
  expect(keepRussianShortWordsTogether("вдохновение ивовый неон")).toBe(
    "вдохновение ивовый неон",
  );
});

test("formats long invitation descriptions without mutating their source", () => {
  const description =
    "Пойдём в парк и на набережную, где для участников подготовили маршрут из нескольких точек";

  expect(keepRussianShortWordsTogether(description)).toBe(
    "Пойдём в\u00a0парк и\u00a0на\u00a0набережную, где для\u00a0участников подготовили маршрут из\u00a0нескольких точек",
  );
  expect(description).toBe(
    "Пойдём в парк и на набережную, где для участников подготовили маршрут из нескольких точек",
  );
});

test("is safe to apply more than once", () => {
  const formatted = keepRussianShortWordsTogether("В парке и у реки");
  expect(keepRussianShortWordsTogether(formatted)).toBe(formatted);
});

test("keeps the semantic phrase ‘ещё раз’ together in either capitalization", () => {
  expect(keepRussianShortWordsTogether("Отправить ещё раз")).toBe("Отправить ещё\u00a0раз");
  expect(keepRussianShortWordsTogether("ОТПРАВИТЬ ЕЩЕ РАЗ")).toBe("ОТПРАВИТЬ ЕЩЕ\u00a0РАЗ");
});
