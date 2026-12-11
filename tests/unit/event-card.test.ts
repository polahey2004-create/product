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
  location: "Коворкинг «Секция»",
};

test("карточка отображает название, категорию и сведения о встрече", () => {
  const html = renderToStaticMarkup(
    createElement(EventCard, { invitation }),
  );

  expect(html).toContain("Вечер настольных игр");
  expect(html).toContain("Настольные игры");
  expect(html).toContain("Суббота, 19 декабря");
  expect(html).toContain("Коворкинг «Секция»");
});
