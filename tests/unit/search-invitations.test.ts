import { expect, test } from "vitest";
import type { Invitation } from "@/lib/demo-invitations";
import { searchInvitations } from "@/lib/search-invitations";

const invitations: Invitation[] = [
  {
    id: "board-games",
    title: "Вечер настольных игр",
    category: "Настольные игры",
    description: "Играем вместе.",
    dateTime: "Суббота, 19 декабря · 18:00",
    dateLabel: "СБ, 19 ДЕК",
    location: "Коворкинг",
    authorHandle: "@radar_test",
    authorUsername: "radar_test",
    authorAvatarUrl: null,
    eventAt: "2027-12-19T15:00:00.000Z",
    status: "published",
    participantCount: 1,
    maxParticipants: 2,
  },
  {
    id: "walk",
    title: "Прогулка по набережной",
    category: "Прогулки",
    description: "Гуляем вместе.",
    dateTime: "Воскресенье, 20 декабря · 12:00",
    dateLabel: "ВС, 20 ДЕК",
    location: "Набережная",
    authorHandle: "@radar_test",
    authorUsername: "radar_test",
    authorAvatarUrl: null,
    eventAt: "2027-12-20T09:00:00.000Z",
    status: "published",
    participantCount: 0,
    maxParticipants: 3,
  },
];

test("ищет по названию и категории без учёта регистра", () => {
  expect(searchInvitations(invitations, "ВЕЧЕР")).toEqual([invitations[0]]);
  expect(searchInvitations(invitations, "  настольные игры  ")).toEqual([
    invitations[0],
  ]);
  expect(searchInvitations(invitations, "прогулки")).toEqual([invitations[1]]);
});

test("поиск принимает обычные пробелы независимо от форматирования отображаемого текста", () => {
  expect(searchInvitations(invitations, "по набережной")).toEqual([
    invitations[1],
  ]);
});

test("пустой запрос и запрос из пробелов возвращают все приглашения", () => {
  expect(searchInvitations(invitations, "")).toEqual(invitations);
  expect(searchInvitations(invitations, "   ")).toEqual(invitations);
});

test("для запроса без совпадений возвращает пустой список", () => {
  expect(searchInvitations(invitations, "театр")).toEqual([]);
});
