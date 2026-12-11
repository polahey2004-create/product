export interface Invitation {
  id: string;
  title: string;
  category: string;
  description: string;
  dateTime: string;
  dateLabel: string;
  location: string;
  authorHandle: string;
  participantCount: number;
  maxParticipants: number;
}

export const demoInvitations: Invitation[] = [
  {
    id: "board-games",
    title: "Вечер настольных игр",
    category: "Настольные игры",
    description:
      "Собираемся поиграть в знакомые стратегии и открыть пару новых игр.",
    dateTime: "Суббота, 19 декабря · 18:00",
    dateLabel: "СБ, 19 ДЕК",
    location: "Коворкинг «Секция»",
    authorHandle: "@maria",
    participantCount: 1,
    maxParticipants: 2,
  },
  {
    id: "riverside-walk",
    title: "Прогулка по набережной",
    category: "Прогулки",
    description:
      "Неспешный маршрут по набережной с остановкой на кофе и фотографиями.",
    dateTime: "Воскресенье, 20 декабря · 12:00",
    dateLabel: "ВС, 20 ДЕК",
    location: "Главный вход в парк",
    authorHandle: "@maria",
    participantCount: 0,
    maxParticipants: 3,
  },
  {
    id: "pottery-workshop",
    title: "Керамика: пробуем гончарный круг",
    category: "Мастер-класс",
    description:
      "Познакомимся с глиной и сделаем небольшую вещь своими руками.",
    dateTime: "Воскресенье, 20 декабря · 15:00",
    dateLabel: "ВС, 20 ДЕК",
    location: "Студия «Тёплая глина»",
    authorHandle: "@maria",
    participantCount: 0,
    maxParticipants: 3,
  },
  {
    id: "short-film-night",
    title: "Короткометражное кино",
    category: "Кино",
    description:
      "Посмотрим подборку коротких фильмов и обсудим любимые моменты.",
    dateTime: "Пятница, 25 декабря · 19:00",
    dateLabel: "ПТ, 25 ДЕК",
    location: "Кинозал «Маяк»",
    authorHandle: "@maria",
    participantCount: 0,
    maxParticipants: 2,
  },
  {
    id: "park-run",
    title: "Пробежка и кофе в парке",
    category: "Спорт",
    description:
      "Лёгкая пробежка в комфортном темпе, после — кофе и знакомство.",
    dateTime: "Суббота, 26 декабря · 10:00",
    dateLabel: "СБ, 26 ДЕК",
    location: "Вход в парк у фонтана",
    authorHandle: "@maria",
    participantCount: 0,
    maxParticipants: 4,
  },
  {
    id: "jazz-jam",
    title: "Джазовый джем для начинающих",
    category: "Музыка",
    description:
      "Открытая встреча для тех, кто хочет послушать или сыграть вместе.",
    dateTime: "Суббота, 26 декабря · 18:30",
    dateLabel: "СБ, 26 ДЕК",
    location: "Репетиционная «Нота»",
    authorHandle: "@maria",
    participantCount: 0,
    maxParticipants: 3,
  },
];
