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
  authorHandle: "@maria",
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
  expect(html).toContain("@maria");
  expect(html).toContain("1/2");
  expect(html).toContain("Пойду!");
});
