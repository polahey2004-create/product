export interface Invitation {
  id: string;
  title: string;
  category: string;
  description: string;
  dateTime: string;
  location: string;
}

export const demoInvitations: Invitation[] = [
  {
    id: "board-games",
    title: "Вечер настольных игр",
    category: "Настольные игры",
    description:
      "Собираемся поиграть в знакомые стратегии и открыть пару новых игр.",
    dateTime: "Суббота, 19 декабря · 18:00",
    location: "Коворкинг «Секция», центр",
  },
  {
    id: "riverside-walk",
    title: "Прогулка по набережной",
    category: "Прогулки",
    description:
      "Неспешный маршрут по набережной с остановкой на кофе и фотографиями.",
    dateTime: "Воскресенье, 20 декабря · 12:00",
    location: "Встречаемся у главного входа в парк",
  },
  {
    id: "pottery-workshop",
    title: "Керамика: пробуем гончарный круг",
    category: "Мастер-класс",
    description:
      "Познакомимся с глиной и сделаем небольшую вещь своими руками.",
    dateTime: "Воскресенье, 20 декабря · 15:00",
    location: "Студия «Тёплая глина»",
  },
  {
    id: "short-film-night",
    title: "Вечер короткометражного кино",
    category: "Кино",
    description:
      "Посмотрим подборку коротких фильмов и обсудим любимые моменты.",
    dateTime: "Пятница, 25 декабря · 19:00",
    location: "Кинозал «Маяк»",
  },
  {
    id: "park-run",
    title: "Пробежка и кофе в парке",
    category: "Спорт",
    description:
      "Лёгкая пробежка в комфортном темпе, после — кофе и знакомство.",
    dateTime: "Суббота, 26 декабря · 10:00",
    location: "Вход в парк у фонтана",
  },
  {
    id: "jazz-jam",
    title: "Джазовый джем для начинающих",
    category: "Музыка",
    description:
      "Открытая встреча для тех, кто хочет послушать или сыграть вместе.",
    dateTime: "Суббота, 26 декабря · 18:30",
    location: "Репетиционная «Нота»",
  },
];
