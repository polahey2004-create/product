export const MAX_ASSISTANT_QUERY_CHARACTERS = 500;
export const MAX_ASSISTANT_CANDIDATES = 30;
export const MAX_FEED_ROWS = 2_000;
const MAX_RAW_RECOMMENDATIONS = 12;
const MAX_EVIDENCE_PER_RECOMMENDATION = 4;

export type EvidenceField = "title" | "category" | "description" | "event_at" | "location";

export type InvitationFeedRecord = {
  invitation_id: string;
  title: string;
  description: string | null;
  category: string;
  event_at: string;
  location: string;
  max_participants: number | string;
  status: string;
  participant_count: number | string;
};

export type AssistantCandidate = {
  invitation_id: string;
  title: string;
  category: string;
  description: string | null;
  event_at: string;
  location: string;
  seats_remaining: number;
};

export type AssistantEvidence = { field: EvidenceField; text: string };

export type RecommendedEvent = {
  invitation_id: string;
  title: string;
  category: string;
  event_at: string;
  location: string;
  participant_count: number;
  max_participants: number;
};

export type Recommendation = {
  event: RecommendedEvent;
  reason: string;
};

export type AssistantResult =
  | { status: "clarification"; message: string; recommendations: [] }
  | { status: "no_events"; message: string; recommendations: [] }
  | { status: "no_matches"; message: string; recommendations: [] }
  | { status: "recommendations"; message: string; recommendations: Recommendation[] };

export class AssistantOutputError extends Error {
  constructor() {
    super("Invalid assistant response");
    this.name = "AssistantOutputError";
  }
}

export class AssistantFeedLimitError extends Error {
  constructor() {
    super("Invitation feed limit exceeded");
    this.name = "AssistantFeedLimitError";
  }
}

const EMAIL_PATTERN = /[\p{L}\p{N}._%+-]+@[\p{L}\p{N}.-]+\.[\p{L}]{2,}/giu;
const URL_PATTERN = /(?:https?:\/\/|www\.)[^\s,;]+/giu;
const HANDLE_PATTERN = /(?<![\p{L}\p{N}])@[\p{L}\p{N}_.-]{2,}/gu;
const PHONE_PATTERN = /(?<![\p{L}\p{N}])\+?\d(?:[\s().-]*\d){9,14}(?!\d)/gu;
const ADDRESS_PHRASE_PATTERN = /(?:по\s+)?(?:адрес(?:у)?|address)\s*[:—-]?\s*[^,;.!?\n]+(?:,\s*(?:д\.?\s*)?\d+[а-яa-z]?)?/giu;
const NAMED_STREET_ADDRESS_PATTERN = /(?<![\p{L}])(?:[\p{L}-]+\s+){0,2}(?:улица|ул\.?|проспект|пр-т|переулок|пер\.?|набережная|наб\.?|шоссе)\s*[^,;.!?\n]*(?:,\s*(?:д\.?\s*)?\d+[а-яa-z]?)?/giu;
const STREET_ADDRESS_PATTERN = /(?<![\p{L}])(?:дом\b|д\.|д(?=\s*\d)|квартира\b|кв\.|кв(?=\s*\d)|корпус\b)\s*[^,;.!?\n]*/giu;
const PERSON_LABEL_PATTERN = /(?:меня\s+зовут|мо[её]\s+имя|организатор(?:\s+мероприятия)?|автор|контактное\s+лицо)\s*[:—-]?\s*[^,;.!?\n]+/giu;
const FULL_NAME_PATTERN = /(?<![\p{L}\p{N}])[\p{Lu}][\p{Ll}]+(?:[-'][\p{Ll}]+)?\s+[\p{Lu}][\p{Ll}]+(?:[-'][\p{Ll}]+)?(?:\s+[\p{Lu}][\p{Ll}]+(?:[-'][\p{Ll}]+)?)?(?![\p{L}\p{N}])/gu;

const STOP_WORDS = new Set([
  "а", "без", "бы", "быть", "в", "во", "вы", "где", "для", "до", "за", "и", "из",
  "или", "как", "к", "ко", "мне", "на", "над", "не", "ни", "но", "о", "об", "от",
  "по", "под", "при", "про", "с", "со", "то", "у", "хочу", "что", "это", "ищу",
  "подбери", "мероприятие", "мероприятия", "событие", "события", "могу", "можно",
]);

const STEM_SUFFIXES = [
  "иями", "ями", "ами", "иях", "ях", "его", "ого", "ему", "ому", "ими", "ыми",
  "ией", "ией", "ией", "иям", "ием", "иях", "ов", "ев", "ей", "ой", "ый", "ий",
  "ая", "яя", "ое", "ее", "ые", "ие", "ую", "юю", "ам", "ям", "ах", "ях", "ом",
  "ем", "ы", "и", "а", "я", "у", "ю", "е", "о", "ь", "й",
].sort((a, b) => b.length - a.length);

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function limitText(value: string, maximum: number) {
  return Array.from(value).slice(0, maximum).join("");
}

export function sanitizePersonalText(value: string, maximum = 800) {
  const sanitized = value
    .replace(EMAIL_PATTERN, " ")
    .replace(URL_PATTERN, " ")
    .replace(HANDLE_PATTERN, " ")
    .replace(PHONE_PATTERN, " ")
    .replace(ADDRESS_PHRASE_PATTERN, " ")
    .replace(NAMED_STREET_ADDRESS_PATTERN, " ")
    .replace(STREET_ADDRESS_PATTERN, " ")
    .replace(PERSON_LABEL_PATTERN, " ")
    .replace(FULL_NAME_PATTERN, " ")
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/\s+/gu, " ")
    .trim();

  return limitText(sanitized, maximum).trim();
}

function parseCount(value: unknown) {
  const parsed = typeof value === "number" ? value : Number(value);
  return Number.isSafeInteger(parsed) && parsed >= 0 ? parsed : null;
}

function stem(token: string) {
  if (!/^[\p{Script=Cyrillic}]+$/u.test(token)) return token;
  for (const suffix of STEM_SUFFIXES) {
    if (token.length - suffix.length >= 3 && token.endsWith(suffix)) {
      return token.slice(0, -suffix.length);
    }
  }
  return token;
}

function tokens(value: string) {
  return value
    .toLocaleLowerCase("ru-RU")
    .match(/[\p{L}\p{N}]{3,}/gu)
    ?.map(stem)
    .filter((token) => !STOP_WORDS.has(token)) ?? [];
}

function eventDateText(eventAt: string) {
  const timestamp = Date.parse(eventAt);
  if (!Number.isFinite(timestamp)) return "";
  return new Intl.DateTimeFormat("ru-RU", {
    dateStyle: "full",
    timeStyle: "short",
    timeZone: "Europe/Moscow",
  }).format(timestamp);
}

function scoreCandidate(queryTokens: string[], fields: AssistantCandidate, dateText: string) {
  if (queryTokens.length === 0) return 0;
  const fieldTokens = [
    { weight: 5, values: new Set(tokens(fields.title)) },
    { weight: 4, values: new Set(tokens(fields.category)) },
    { weight: 2, values: new Set(tokens(fields.description ?? "")) },
    { weight: 1, values: new Set(tokens(fields.location)) },
    { weight: 2, values: new Set(tokens(dateText)) },
  ];

  return queryTokens.reduce((score, token) => {
    const weight = fieldTokens.reduce((best, field) => (
      field.values.has(token) ? Math.max(best, field.weight) : best
    ), 0);
    return score + weight;
  }, 0);
}

type PreparedCandidate = {
  event: RecommendedEvent;
  context: AssistantCandidate;
  dateText: string;
};

export function prepareAssistantCandidates(
  rows: unknown,
  query: string,
  now = Date.now(),
): PreparedCandidate[] {
  if (!Array.isArray(rows)) throw new AssistantFeedLimitError();
  if (rows.length > MAX_FEED_ROWS) throw new AssistantFeedLimitError();

  const queryTokens = [...new Set(tokens(query))];
  const prepared: PreparedCandidate[] = [];

  for (const value of rows) {
    if (!value || typeof value !== "object") continue;
    const row = value as Partial<InvitationFeedRecord>;
    if (row.status !== "published" || typeof row.invitation_id !== "string"
      || !UUID_PATTERN.test(row.invitation_id) || typeof row.title !== "string"
      || typeof row.category !== "string" || typeof row.event_at !== "string"
      || typeof row.location !== "string") continue;

    const eventTimestamp = Date.parse(row.event_at);
    const participantCount = parseCount(row.participant_count);
    const maxParticipants = parseCount(row.max_participants);
    if (!Number.isFinite(eventTimestamp) || eventTimestamp <= now
      || participantCount === null || maxParticipants === null || maxParticipants < 1
      || participantCount >= maxParticipants) continue;

    const title = sanitizePersonalText(row.title, 180);
    const category = sanitizePersonalText(row.category, 100);
    const description = typeof row.description === "string"
      ? sanitizePersonalText(row.description, 800)
      : "";
    const location = sanitizePersonalText(row.location, 180);
    if (!title) continue;

    const context: AssistantCandidate = {
      invitation_id: row.invitation_id,
      title,
      category,
      description: description || null,
      event_at: row.event_at,
      location,
      seats_remaining: maxParticipants - participantCount,
    };
    const dateText = eventDateText(row.event_at);
    prepared.push({
      context,
      dateText,
      event: {
        invitation_id: row.invitation_id,
        title: row.title,
        category: row.category,
        event_at: row.event_at,
        location: row.location,
        participant_count: participantCount,
        max_participants: maxParticipants,
      },
    });
  }

  return prepared
    .map((candidate) => ({
      ...candidate,
      relevance: scoreCandidate(queryTokens, candidate.context, candidate.dateText),
    }))
    .sort((a, b) => {
      const byRelevance = b.relevance - a.relevance;
      if (byRelevance !== 0) return byRelevance;
      const byDate = Date.parse(a.event.event_at) - Date.parse(b.event.event_at);
      if (byDate !== 0) return byDate;
      return a.event.invitation_id < b.event.invitation_id
        ? -1
        : a.event.invitation_id > b.event.invitation_id ? 1 : 0;
    })
    .slice(0, MAX_ASSISTANT_CANDIDATES);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === "object" && !Array.isArray(value));
}

const EVIDENCE_FIELDS = new Set<EvidenceField>([
  "title", "category", "description", "event_at", "location",
]);

const PRICE_CONSTRAINT_PATTERN = /(?:стоимост|сколько\s+стоит|цен(?:а|у|ы)|бюджет|бесплат\w*|не\s+дороже|до\s+\d+\s*(?:₽|руб(?:лей)?|р\.?))|(?:\d+\s*(?:₽|руб(?:лей)?|р\.?))/iu;
const NON_EVENT_TOPIC_PATTERN = /(?:акци\w*|инвест\w*|рецепт\w*|лазан\w*|приготов\w*)/iu;
const EVENT_TOPIC_PATTERN = /(?:мероприяти|событи|встреч|заняти|концерт|выстав|клуб|прогул|игр|йог|спорт|бадминтон|джем|керами|мастер[ -]?класс|волейбол|поход|экскурс|книжн|театр|кино|музе|танц|викторин|трениров|плаван|медитац)/iu;
const TIME_PREFERENCE_PATTERN = /(?:сегодня|завтра|послезавтра|выходн|будн|понедел|вторник|сред|четверг|пятниц|суббот|воскрес|утром|дн[её]м|вечером|ночью|после\s+обеда|до\s+обеда|\b\d{1,2}[:.]\d{2}\b|\b\d{1,2}[./]\d{1,2}(?:[./]\d{2,4})?\b)/iu;
const LOCATION_PREFERENCE_PATTERN = /(?:метро|м\.|рядом|поближе|место|адрес|локац)/iu;

function formatEventTime(eventAt: string) {
  return new Intl.DateTimeFormat("ru-RU", {
    dateStyle: "long",
    timeStyle: "short",
    timeZone: "Europe/Moscow",
  }).format(new Date(eventAt));
}

export function validateAssistantOutput(
  value: unknown,
  candidates: PreparedCandidate[],
  query = "",
): Recommendation[] {
  if (!isRecord(value)) {
    throw new AssistantOutputError();
  }

  // A missing list is a safe empty result: it cannot introduce an event or a claim.
  // A malformed list still fails closed, and all supplied IDs are checked below.
  if (!Object.hasOwn(value, "recommendations")) return [];
  if (!Array.isArray(value.recommendations) || value.recommendations.length > MAX_RAW_RECOMMENDATIONS) {
    throw new AssistantOutputError();
  }

  const byId = new Map(candidates.map((candidate) => [candidate.context.invitation_id, candidate]));
  const grouped = new Map<string, { candidate: PreparedCandidate; evidence: AssistantEvidence[]; seenTexts: Set<string> }>();

  for (const recommendation of value.recommendations) {
    if (!isRecord(recommendation) || typeof recommendation.invitation_id !== "string") {
      throw new AssistantOutputError();
    }

    const candidate = byId.get(recommendation.invitation_id);
    if (!candidate) throw new AssistantOutputError();

    const group = grouped.get(recommendation.invitation_id) ?? {
      candidate,
      evidence: [],
      seenTexts: new Set<string>(),
    };
    grouped.set(recommendation.invitation_id, group);

    if (!Array.isArray(recommendation.evidence)) continue;
    for (const entry of recommendation.evidence) {
      if (!isRecord(entry) || typeof entry.field !== "string" || typeof entry.text !== "string"
        || !EVIDENCE_FIELDS.has(entry.field as EvidenceField) || entry.text.length === 0
        || entry.text.length > 200 || entry.text.includes("[")) continue;

      const field = entry.field as EvidenceField;
      const fieldValue = candidate.context[field];
      // Only exact, non-empty excerpts from the sanitized server context can be shown.
      if (typeof fieldValue !== "string" || !fieldValue.includes(entry.text)) continue;
      if (group.seenTexts.has(entry.text)) continue;
      group.seenTexts.add(entry.text);
      if (group.evidence.length < MAX_EVIDENCE_PER_RECOMMENDATION) {
        group.evidence.push({ field, text: entry.text });
      }
    }
  }

  const result: Recommendation[] = [];
  for (const { candidate, evidence } of grouped.values()) {
    if (result.length >= 3) break;
    if (evidence.length === 0) continue;

    const displayedEvidence = [...evidence];
    if (TIME_PREFERENCE_PATTERN.test(query)
      && !displayedEvidence.some((item) => item.field === "event_at")) {
      displayedEvidence.push({ field: "event_at", text: candidate.context.event_at });
    }
    if (LOCATION_PREFERENCE_PATTERN.test(query)
      && !displayedEvidence.some((item) => item.field === "location")) {
      displayedEvidence.push({ field: "location", text: candidate.context.location });
    }

    const reasonParts = displayedEvidence.map(({ field, text }) => {
      if (field === "title" || field === "category") return `Тема: «${text}»`;
      if (field === "description") return `В описании: «${text}»`;
      if (field === "event_at") return `Дата и время: ${formatEventTime(candidate.event.event_at)}`;
      return `Место встречи: «${text}»`;
    });
    result.push({ event: candidate.event, reason: `${reasonParts.join("; ")}.` });
  }

  return result;
}

export async function buildAssistantResult(
  query: string,
  rows: unknown,
  generate: (query: string, candidates: AssistantCandidate[]) => Promise<unknown>,
  now = Date.now(),
): Promise<AssistantResult> {
  const safeQuery = sanitizePersonalText(query, MAX_ASSISTANT_QUERY_CHARACTERS);
  if (!safeQuery) {
    return {
      status: "clarification",
      message: "Напишите, какое мероприятие, дата или место вам интересны.",
      recommendations: [],
    };
  }

  const candidates = prepareAssistantCandidates(rows, safeQuery, now);
  if (candidates.length === 0) {
    return {
      status: "no_events",
      message: "Сейчас нет будущих опубликованных мероприятий со свободными местами.",
      recommendations: [],
    };
  }

  if (PRICE_CONSTRAINT_PATTERN.test(safeQuery)) {
    return {
      status: "clarification",
      message: "В данных «Радара» нет стоимости мероприятия. Подойдёт вариант, цену которого пока нельзя подтвердить?",
      recommendations: [],
    };
  }

  if (NON_EVENT_TOPIC_PATTERN.test(safeQuery) && !EVENT_TOPIC_PATTERN.test(safeQuery)) {
    return {
      status: "clarification",
      message: "Я подбираю мероприятия «Радара». Напишите, что хотели бы посетить, когда или где.",
      recommendations: [],
    };
  }

  const modelOutput = await generate(safeQuery, candidates.map(({ context }) => context));
  const recommendations = validateAssistantOutput(modelOutput, candidates, safeQuery);
  if (recommendations.length === 0) {
    return {
      status: "no_matches",
      message: "Подходящих мероприятий не нашлось. Попробуйте уточнить интерес, дату или место.",
      recommendations: [],
    };
  }
  return {
    status: "recommendations",
    message: "Нашёл подходящие мероприятия.",
    recommendations,
  };
}
