import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, test } from "vitest";
import { EventCard } from "@/components/event-card";
import type { Invitation } from "@/lib/demo-invitations";

const invitation: Invitation = {
  id: "board-games",
  title: "Вечер настольных игр",
  category: "Настольные игры",
  description: "Собираемся поиграть вместе.",
  dateTime: "Суббота, 19 декабря · 18:00",
  dateLabel: "СБ, 19 ДЕК",
  location: "Коворкинг «Секция»",
  authorHandle: "@radar_test",
  authorUsername: "radar_test",
  authorAvatarUrl: null,
  eventAt: "2027-12-19T15:00:00.000Z",
  status: "published",
  participantCount: 1,
  maxParticipants: 2,
};

test("карточка отображает название, категорию и сведения о встрече", () => {
  const html = renderToStaticMarkup(
    createElement(EventCard, {
      invitation,
      joined: false,
      onToggleParticipation: () => undefined,
    }),
  );

  expect(html).toContain("Вечер настольных игр");
  expect(html).toContain('data-category="Настольные игры"');
  expect(html).toContain("Суббота, 19 декабря");
  expect(html).toContain("Коворкинг «Секция»");
  expect(html).toContain("@radar_test");
  expect(html).toContain('src="/forum/avatar.svg"');
  expect(html).toContain("1/2");
  expect(html).toContain("Пойду!");
});

test("карточка не прибавляет участие текущего пользователя к серверному счётчику повторно", () => {
  const html = renderToStaticMarkup(
    createElement(EventCard, {
      invitation,
      joined: true,
      onToggleParticipation: () => undefined,
    }),
  );

  expect(html).toContain("1/2");
});

test("карточка собственного приглашения не предлагает записаться автору", () => {
  const ownInvitation: Invitation = { ...invitation, isMine: true };
  const html = renderToStaticMarkup(
    createElement(EventCard, {
      invitation: ownInvitation,
      joined: false,
      onToggleParticipation: () => undefined,
    }),
  );

  expect(html).not.toContain("Пойду!");
  expect(html).not.toContain('aria-label="Присоединиться:');
});

test("карточка форматирует название и местоположение только при отображении", () => {
  const longInvitation: Invitation = {
    ...invitation,
    title: "ПРОБЕЖКА И КОФЕ В ПАРКЕ",
    location: "Вход У парка",
  };
  const html = renderToStaticMarkup(
    createElement(EventCard, {
      invitation: longInvitation,
      joined: false,
      onToggleParticipation: () => undefined,
    }),
  );

  expect(html).toContain("ПРОБЕЖКА И\u00a0КОФЕ В\u00a0ПАРКЕ");
  expect(html).toContain("Вход У\u00a0парка");
  expect(longInvitation.title).toBe("ПРОБЕЖКА И КОФЕ В ПАРКЕ");
  expect(longInvitation.location).toBe("Вход У парка");
});

test("избранное доступно как отдельное действие и отражает состояние сохранения", () => {
  const onToggleFavorite = () => undefined;
  const unsaved = renderToStaticMarkup(
    createElement(EventCard, {
      invitation,
      joined: false,
      isFavorite: false,
      onToggleParticipation: () => undefined,
      onToggleFavorite,
    }),
  );
  const saved = renderToStaticMarkup(
    createElement(EventCard, {
      invitation,
      joined: false,
      isFavorite: true,
      onToggleParticipation: () => undefined,
      onToggleFavorite,
    }),
  );

  expect(unsaved).toContain('aria-label="Добавить в избранное: Вечер настольных игр"');
  expect(unsaved).toContain('aria-pressed="false"');
  expect(saved).toContain('aria-label="Убрать из избранного: Вечер настольных игр"');
  expect(saved).toContain('aria-pressed="true"');
});
