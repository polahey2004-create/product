export const MAX_ASSISTANT_QUERY_CHARACTERS = 500;
export const MAX_ASSISTANT_HISTORY_MESSAGES = 8;
export const MAX_ASSISTANT_HISTORY_CHARACTERS = 2_400;
export const MAX_ASSISTANT_EXCLUDED_EVENT_IDS = 60;
export const MAX_ASSISTANT_CANDIDATES = 30;
export const MAX_FEED_ROWS = 2_000;
export const MAX_ASSISTANT_DESCRIPTION_CHARACTERS = 5_000;
export const MAX_ASSISTANT_REPLY_CHARACTERS = 700;
const MAX_EVIDENCE_PER_RECOMMENDATION = 2;
const MAX_MODEL_EVIDENCE_PER_RECOMMENDATION = 4;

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

export type AssistantConversationMessage = { role: "user" | "assistant"; content: string };

export type AssistantSpeechAct = "recommend" | "alternative" | "clarify" | "no_match";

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

export type AssistantSearchOptions = {
  excludedEventIds?: readonly string[];
};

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

export class AssistantContextError extends Error {
  constructor() {
    super("Invalid assistant conversation context");
    this.name = "AssistantContextError";
  }
}

const EMAIL_PATTERN = /[\p{L}\p{N}._%+-]+@[\p{L}\p{N}.-]+\.[\p{L}]{2,}/giu;
const URL_PATTERN = /(?:https?:\/\/|www\.)[^\s,;]+/giu;
const HANDLE_PATTERN = /(?<![\p{L}\p{N}])@[\p{L}\p{N}_.-]{2,}/gu;
const PHONE_PATTERN = /(?<![\p{L}\p{N}])\+?\d(?:[\s().-]*\d){9,14}(?!\d)/gu;
const ADDRESS_PHRASE_PATTERN = /(?:по\s+)?(?:адрес(?:у)?|address)\s*[:—-]?\s*[^,;.!?\n]+(?:,\s*(?:д\.?\s*)?\d+[а-яa-z]?)?/giu;
const NAMED_STREET_ADDRESS_PATTERN = /(?<![\p{L}])(?:[\p{L}-]+\s+){0,2}(?:улица|ул\.?|проспект|пр-т|переулок|пер\.?|набережная|наб\.?|шоссе)(?![\p{L}])\s*[^,;.!?\n]*(?:,\s*(?:д\.?\s*)?\d+[а-яa-z]?)?/giu;
const STREET_ADDRESS_PATTERN = /(?<![\p{L}])(?:дом\b|д\.|д(?=\s*\d)|квартира\b|кв\.|кв(?=\s*\d)|корпус\b)\s*[^,;.!?\n]*/giu;
const PERSON_LABEL_PATTERN = /(?:меня\s+зовут|мо[её]\s+имя|организатор(?:\s+мероприятия)?|автор|контактное\s+лицо)\s*[:—-]?\s*[^,;.!?\n]+/giu;
const FULL_NAME_PATTERN = /(?<![\p{L}\p{N}])[\p{Lu}][\p{Ll}]+(?:[-'][\p{Ll}]+)?\s+[\p{Lu}][\p{Ll}]+(?:[-'][\p{Ll}]+)?(?:\s+[\p{Lu}][\p{Ll}]+(?:[-'][\p{Ll}]+)?)?(?![\p{L}\p{N}])/gu;

const STOP_WORDS = new Set([
  "а", "без", "бы", "быть", "в", "во", "вы", "где", "для", "до", "за", "и", "из",
  "или", "как", "к", "ко", "мне", "на", "над", "не", "ни", "но", "о", "об", "от",
  "по", "под", "при", "про", "с", "со", "то", "у", "хочу", "что", "это", "ищу",
  "подбери", "мероприятие", "мероприятия", "событие", "события", "могу", "можно",
  "куда", "сходить", "хочется", "сегодняшний", "сегодняшнего",
]);

// Event-type words are useful for broad category search, but too common to
// identify a particular card when a user refers to its title directly.
const GENERIC_TITLE_TOKENS = new Set([
  "концерт", "фестивал", "выставк", "музе", "прогулк", "встреч", "заняти",
  "вечер", "игр", "мастер", "класс", "лекц", "книжн", "йог", "спектакл",
]);

const STEM_SUFFIXES = [
  "ическими", "ического", "ическому", "ическую", "ическому", "ических", "ический", "ическое", "ической", "ические",
  "ичного", "ичному", "ичную", "ичным", "ичной", "ичные", "ичных", "ичное", "ичной",
  "иями", "ями", "ами", "иях", "ях", "его", "ого", "ему", "ому", "ими", "ыми",
  "ией", "ией", "ией", "иям", "ием", "иях", "ов", "ев", "ей", "ой", "ый", "ий",
  "ая", "яя", "ое", "ее", "ые", "ие", "ую", "юю", "ам", "ям", "ах", "ях", "ом",
  "ем", "ы", "и", "а", "я", "у", "ю", "е", "о", "ь", "й",
].sort((a, b) => b.length - a.length);

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function limitText(value: string, maximum: number) {
  return Array.from(value).slice(0, maximum).join("");
}

function sanitizeText(value: string, maximum: number, removeUnlabelledNamePairs: boolean) {
  const sanitized = value
    .replace(EMAIL_PATTERN, " ")
    .replace(URL_PATTERN, " ")
    .replace(HANDLE_PATTERN, " ")
    .replace(PHONE_PATTERN, " ")
    .replace(ADDRESS_PHRASE_PATTERN, " ")
    .replace(NAMED_STREET_ADDRESS_PATTERN, " ")
    .replace(STREET_ADDRESS_PATTERN, " ")
    .replace(PERSON_LABEL_PATTERN, " ")
    .replace(removeUnlabelledNamePairs ? FULL_NAME_PATTERN : /$^/gu, " ")
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/[.!?]\s*[,;:]+/g, (value) => value[0] ?? "")
    .replace(/[,;:]\s*[,;:]+/g, ",")
    .replace(/\s+([,.;!?])/g, "$1")
    .replace(/\s+/gu, " ")
    .trim();

  return limitText(sanitized, maximum).trim();
}

export function sanitizePersonalText(value: string, maximum = 800) {
  return sanitizeText(value, maximum, true);
}

export function sanitizeEventTitle(value: string, maximum = 180) {
  // Keep the proper name immediately following a public event type (for
  // example, a concert title), while still removing unlabelled full names in
  // other title positions and all explicitly labelled/private contact data.
  const cleaned = sanitizeText(value, maximum, false);
  return cleaned
    .replace(FULL_NAME_PATTERN, (name, offset) => (
      offset === 0 && /^(?:концерт|фестиваль|спектакль|фильм|выставка|лекция|книга)\s/iu.test(name)
        ? name
        : " "
    ))
    .replace(/\s+/gu, " ")
    .trim();
}

export function sanitizeAssistantHistory(value: unknown): AssistantConversationMessage[] {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.length > MAX_ASSISTANT_HISTORY_MESSAGES) throw new AssistantContextError();
  const messages: AssistantConversationMessage[] = [];
  for (const entry of value) {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) throw new AssistantContextError();
    const record = entry as Record<string, unknown>;
    if (Object.keys(record).sort().join(",") !== "content,role"
      || (record.role !== "user" && record.role !== "assistant")
      || typeof record.content !== "string"
      || Array.from(record.content).length > MAX_ASSISTANT_QUERY_CHARACTERS) {
      throw new AssistantContextError();
    }
    const content = sanitizePersonalText(record.content, MAX_ASSISTANT_QUERY_CHARACTERS);
    if (content) messages.push({ role: record.role, content });
  }

  let total = 0;
  const bounded: AssistantConversationMessage[] = [];
  for (const message of messages.reverse()) {
    const length = Array.from(message.content).length;
    if (total + length > MAX_ASSISTANT_HISTORY_CHARACTERS) break;
    bounded.unshift(message);
    total += length;
  }
  return bounded;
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

const SEMANTIC_GROUPS = [
  { tag: "romance", query: /(?:свидан|романт|вдво|парой|парами|уютн|отношен|нежн|атмосферн|вечерн)/iu, event: /(?:романт|прогул|кофе|ресторан|выстав|музе|галере|парк|вечер|ужин|вдво|уютн)/iu },
  { tag: "music", query: /(?:концерт|музык|групп|песн|рок|поп|джаз|рэп|дидже|фестивал|выступлен)/iu, event: /(?:концерт|музык|групп|песн|рок|поп|джаз|рэп|дидже|фестивал|выступлен)/iu },
  { tag: "culture", query: /(?:выстав|музе|галере|искусств|экспозиц|театр|кино|спектакл|культур)/iu, event: /(?:выстав|музе|галере|искусств|экспозиц|театр|кино|спектакл|культур)/iu },
  { tag: "outdoors", query: /(?:природ|свеж|улиц|парк|лес|поход|прогул|набереж|велопрогул)/iu, event: /(?:природ|свеж|улиц|парк|лес|поход|прогул|набереж|велопрогул)/iu },
  { tag: "social", query: /(?:компан|познаком|общен|вместе|друз|общат|тус|вечерин|один|одной)/iu, event: /(?:компан|познаком|общен|вместе|друз|общат|тус|вечерин|знакомств|команд)/iu },
  { tag: "dance", query: /(?:танц|дискотек|танцпол)/iu, event: /(?:танц|дискотек|танцпол)/iu },
  { tag: "calm", query: /(?:спокой|расслаб|размерен|без\s+спеш|уютн|тих|не\s+актив|отдых)/iu, event: /(?:спокой|расслаб|размерен|без\s+спеш|уютн|тих|отдых)/iu },
  { tag: "active", query: /(?:активн|энергич|движен|спорт|тренир|нагрузк|соревнован)/iu, event: /(?:активн|энергич|движен|спорт|тренир|нагрузк|соревнован|волейбол|бадминтон|бег|фитнес)/iu },
  { tag: "creative", query: /(?:творч|созда|сделать|своими\s+руками|рисован|лепк|мастерск|керамик)/iu, event: /(?:творч|созда|своими\s+руками|рисован|лепк|мастерск|керамик|мастер[ -]?класс)/iu },
] as const;

const CALM_PREFERENCE_PATTERN = /(?:спокой|расслаб|размерен|без\s+спеш|уютн|тих|не\s+актив)/iu;
const CALM_NEGATION_PATTERN = /не\s+(?:(?:хочу|ищу|нужно|надо|предлагай)\s+)*(?:спокой|расслаб|размерен|уютн|тих)/iu;
const CALM_DESCRIPTION_PATTERN = /(?:спокой|расслаб|размерен|без\s+спеш|уютн|тих)/iu;
const MUSIC_ACT_PATTERN = /(?:концерт(?:а|е|у|ом)?(?:\s+(?:групп(?:а|ы|е|у|ой)|исполнител(?:ь|я|е|ю|ем)))?|групп(?:а|ы|е|у|ой)|исполнител(?:ь|я|е|ю|ем))\s+(?:«([^»]{2,80})»|"([^"]{2,80})"|([\p{Lu}][\p{L}\p{M}'’.-]*(?:\s+[\p{Lu}][\p{L}\p{M}'’.-]*){0,2}))/u;

function semanticTags(value: string) {
  return new Set<string>(SEMANTIC_GROUPS.filter(({ query }) => query.test(value)).map(({ tag }) => tag));
}

function candidateSemanticTags(fields: AssistantCandidate) {
  const text = `${fields.title} ${fields.category} ${fields.description ?? ""} ${fields.location}`;
  return new Set<string>(SEMANTIC_GROUPS.filter(({ event }) => event.test(text)).map(({ tag }) => tag));
}

function retrievalText(query: string, history: readonly AssistantConversationMessage[]) {
  const currentTags = semanticTags(query);
  const explicitShift = /(?:теперь|передумал|передумала|вместо этого|другой запрос|сменим тему|лучше (?:хочу|давай)|не свидание|не прогулк)/iu.test(query);
  // A new explicit intent supersedes earlier topics for retrieval. The full short
  // history still goes to the model so it can retain preferences and exclusions.
  if (currentTags.size > 0 || explicitShift) return query;
  const recentUserMessages = history.filter((turn) => turn.role === "user").slice(-2).map((turn) => turn.content);
  return [...recentUserMessages, query].join(" ");
}

function exclusionTerms(value: string) {
  const terms: Array<{ tokens: Set<string>; tags: Set<string> }> = [];
  const pattern = /(?<![\p{L}])(?:без|кроме|исключи|не\s+предлагай|не\s+хочу)\s+([^,.;!?\n]{1,60})/giu;
  for (const match of value.matchAll(pattern)) {
    const phrase = match[1]?.trim();
    if (phrase) terms.push({ tokens: new Set(tokens(phrase)), tags: semanticTags(phrase) });
  }
  return terms;
}

function isExplicitlyExcluded(fields: AssistantCandidate, query: string, history: readonly AssistantConversationMessage[]) {
  const currentExclusions = exclusionTerms(query);
  const currentTags = semanticTags(query);
  const previousExclusions = history.filter((turn) => turn.role === "user").flatMap((turn) => exclusionTerms(turn.content));
  const exclusions = [
    ...previousExclusions.filter(({ tags }) => (
      ![...tags].some((tag) => currentTags.has(tag))
      || currentExclusions.some((current) => [...current.tags].some((tag) => tags.has(tag)))
    )),
    ...currentExclusions,
  ];
  if (exclusions.length === 0) return false;
  const candidateText = `${fields.title} ${fields.category} ${fields.description ?? ""}`;
  const candidateTokens = new Set(tokens(candidateText));
  const candidateTags = candidateSemanticTags(fields);
  return exclusions.some(({ tokens: excludedTokens, tags }) => (
    [...excludedTokens].some((token) => candidateTokens.has(token))
    || [...tags].some((tag) => candidateTags.has(tag))
  ));
}

function scoreCandidate(query: string, fields: AssistantCandidate, dateText: string, history: readonly AssistantConversationMessage[]) {
  const queryTokens = [...new Set(tokens(retrievalText(query, history)))];
  const includeDate = TIME_PREFERENCE_PATTERN.test(query);
  const fieldTokens = [
    { weight: 5, values: new Set(tokens(fields.title)) },
    { weight: 4, values: new Set(tokens(fields.category)) },
    { weight: 3, values: new Set(tokens(fields.description ?? "")) },
    { weight: 1, values: new Set(tokens(fields.location)) },
    ...(includeDate ? [{ weight: 2, values: new Set(tokens(dateText)) }] : []),
  ];

  const lexicalScore = queryTokens.reduce((score, token) => {
    const weight = fieldTokens.reduce((best, field) => (
      field.values.has(token) ? Math.max(best, field.weight) : best
    ), 0);
    return score + weight;
  }, 0);
  const semanticOverlap = [...semanticTags(retrievalText(query, history))]
    .filter((tag) => candidateSemanticTags(fields).has(tag)).length;
  const titleMatch = directTitleMatch(query, fields.title);
  return lexicalScore + semanticOverlap * 6 + (titleMatch ? 12 : 0);
}

function editDistanceAtMostOne(left: string, right: string) {
  if (left === right) return true;
  if (Math.abs(left.length - right.length) > 1) return false;
  let leftIndex = 0;
  let rightIndex = 0;
  let differences = 0;
  while (leftIndex < left.length && rightIndex < right.length) {
    if (left[leftIndex] === right[rightIndex]) {
      leftIndex += 1;
      rightIndex += 1;
      continue;
    }
    differences += 1;
    if (differences > 1) return false;
    if (left.length > right.length) leftIndex += 1;
    else if (right.length > left.length) rightIndex += 1;
    else { leftIndex += 1; rightIndex += 1; }
  }
  if (leftIndex < left.length || rightIndex < right.length) differences += 1;
  return differences <= 1;
}

function directTitleMatch(query: string, title: string) {
  const queryTokens = [...new Set(tokens(query))];
  const titleTokens = [...new Set(tokens(title))]
    .filter((token) => !GENERIC_TITLE_TOKENS.has(token) && token.length >= 3);
  return titleTokens.some((titleToken) => queryTokens.some((queryToken) => (
    queryToken.length >= 3 && editDistanceAtMostOne(queryToken, titleToken)
  )));
}

export type PreparedCandidate = {
  event: RecommendedEvent;
  context: AssistantCandidate;
  dateText: string;
  relevance: number;
  excluded: boolean;
};

function prepareCandidateSet(
  rows: unknown,
  query: string,
  now = Date.now(),
  history: readonly AssistantConversationMessage[] = [],
  options: AssistantSearchOptions = {},
): { candidates: PreparedCandidate[]; availableCount: number; availableCandidates: PreparedCandidate[] } {
  if (!Array.isArray(rows)) throw new AssistantFeedLimitError();
  if (rows.length > MAX_FEED_ROWS) throw new AssistantFeedLimitError();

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

    const title = sanitizeEventTitle(row.title, 180);
    const category = sanitizePersonalText(row.category, 100);
    const description = typeof row.description === "string"
      ? sanitizePersonalText(row.description, MAX_ASSISTANT_DESCRIPTION_CHARACTERS)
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
      relevance: 0,
      excluded: false,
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

  const action = shortReplyAction(query, history);
  const effectiveQuery = action === "expand" || action === "more"
    ? previousSearchIntent(history)
    : query;
  const broadBrowse = isBroadBrowseQuery(effectiveQuery);
  const dateWindow = action === "expand" || (action === "more" && acceptedSearchExpansion(history))
    ? null
    : requestedDateWindow(effectiveQuery, now);
  const excludedIds = new Set((options.excludedEventIds ?? []).filter((id) => UUID_PATTERN.test(id)));
  const inDateWindow = (candidate: PreparedCandidate) => !dateWindow
    || (Date.parse(candidate.event.event_at) >= dateWindow.start && Date.parse(candidate.event.event_at) < dateWindow.end);

  const sorted = prepared
    .map((candidate) => ({
      ...candidate,
      relevance: scoreCandidate(effectiveQuery, candidate.context, candidate.dateText, history),
      // Prior cards are omitted for “more” searches, but a fresh direct
      // reference to a title is an explicit request to see that card again.
      excluded: (excludedIds.has(candidate.event.invitation_id)
        && !directTitleMatch(effectiveQuery, candidate.context.title))
        || isExplicitlyExcluded(candidate.context, effectiveQuery, history),
    }))
    .sort((a, b) => {
      const byRelevance = b.relevance - a.relevance;
      if (byRelevance !== 0) return byRelevance;
      const byDate = Date.parse(a.event.event_at) - Date.parse(b.event.event_at);
      if (byDate !== 0) return byDate;
      return a.event.invitation_id < b.event.invitation_id
        ? -1
        : a.event.invitation_id > b.event.invitation_id ? 1 : 0;
    });
  const availableInWindow = sorted.filter((candidate) => !candidate.excluded && inDateWindow(candidate));
  const relevant = availableInWindow.filter(({ relevance }) => relevance > 0);
  const broadSelection = broadBrowse || action === "expand" || action === "more";
  const selection = broadSelection
    ? diversifyCandidates(availableInWindow, MAX_ASSISTANT_CANDIDATES)
      .map((candidate) => candidate.relevance > 0 ? candidate : { ...candidate, relevance: 1 })
    : relevant;
  return {
    candidates: selection.slice(0, MAX_ASSISTANT_CANDIDATES),
    availableCount: prepared.length,
    availableCandidates: availableInWindow,
  };
}

function diversifyCandidates(candidates: PreparedCandidate[], maximum: number) {
  const groups = new Map<string, PreparedCandidate[]>();
  for (const candidate of candidates) {
    const group = candidate.context.category.trim().toLocaleLowerCase("ru-RU") || "прочее";
    const bucket = groups.get(group) ?? [];
    bucket.push(candidate);
    groups.set(group, bucket);
  }
  const result: PreparedCandidate[] = [];
  const categories = [...groups.keys()];
  while (result.length < maximum) {
    let added = false;
    for (const category of categories) {
      const next = groups.get(category)?.shift();
      if (next) { result.push(next); added = true; }
      if (result.length >= maximum) break;
    }
    if (!added) break;
  }
  return result;
}

export function prepareAssistantCandidates(
  rows: unknown,
  query: string,
  now = Date.now(),
  history: readonly AssistantConversationMessage[] = [],
  options: AssistantSearchOptions = {},
): PreparedCandidate[] {
  return prepareCandidateSet(rows, query, now, history, options).candidates;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === "object" && !Array.isArray(value));
}

const EVIDENCE_FIELDS = new Set<EvidenceField>([
  "title", "category", "description", "event_at", "location",
]);

const PRICE_CONSTRAINT_PATTERN = /(?:не\s+дороже|не\s+выше|в\s+пределах\s+(?:бюджета\s+)?\d+|бюджет[^,.;!?]{0,24}\d+|до\s+\d+\s*(?:₽|руб(?:лей)?|р\.?|руб)|бесплатно|сколько\s+стоит|какая\s+(?:цена|стоимость))/iu;
const NON_EVENT_TOPIC_PATTERN = /(?:акци\w*|инвест\w*|рецепт\w*|лазан\w*|приготов\w*)/iu;
const EVENT_TOPIC_PATTERN = /(?:мероприяти|событи|встреч|заняти|концерт|выстав|клуб|прогул|игр|йог|спорт|бадминтон|джем|керами|мастер[ -]?класс|волейбол|поход|экскурс|книжн|театр|кино|музе|танц|викторин|трениров|плаван|медитац)/iu;
const TIME_PREFERENCE_PATTERN = /(?:сегодня|завтра|послезавтра|выходн|будн|понедел|вторник|сред|четверг|пятниц|суббот|воскрес|утром|дн[её]м|вечером|ночью|после\s+обеда|до\s+обеда|\b\d{1,2}[:.]\d{2}\b|\b\d{1,2}[./]\d{1,2}(?:[./]\d{2,4})?\b)/iu;
const LOCATION_PREFERENCE_PATTERN = /(?:метро|м\.|рядом|поближе|место|адрес|локац)/iu;

type DateWindow = { start: number; end: number; label: string };

function moscowParts(timestamp: number) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/Moscow", year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(timestamp);
  return {
    year: Number(parts.find((part) => part.type === "year")?.value),
    month: Number(parts.find((part) => part.type === "month")?.value),
    day: Number(parts.find((part) => part.type === "day")?.value),
  };
}

function localMidnightUtc(year: number, month: number, day: number) {
  const utcGuess = Date.UTC(year, month - 1, day);
  const local = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/Moscow", year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
  }).formatToParts(utcGuess);
  const get = (type: string) => Number(local.find((part) => part.type === type)?.value);
  const localAsUtc = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"), get("second"));
  const offset = localAsUtc - utcGuess;
  return utcGuess - offset;
}

const WEEKDAYS = [
  { pattern: /понедел/iu, label: "в понедельник", day: 1 },
  { pattern: /вторник/iu, label: "во вторник", day: 2 },
  { pattern: /сред(?:у|а|е)?/iu, label: "в среду", day: 3 },
  { pattern: /четверг/iu, label: "в четверг", day: 4 },
  { pattern: /пятниц/iu, label: "в пятницу", day: 5 },
  { pattern: /суббот/iu, label: "в субботу", day: 6 },
  { pattern: /воскрес/iu, label: "в воскресенье", day: 0 },
];

function requestedDateWindow(query: string, now: number): DateWindow | null {
  const parts = moscowParts(now);
  const todayStart = localMidnightUtc(parts.year, parts.month, parts.day);
  const dayMs = 24 * 60 * 60 * 1_000;
  if (/выходн/iu.test(query)) {
    const weekday = new Date(Date.UTC(parts.year, parts.month - 1, parts.day)).getUTCDay();
    const untilSaturday = weekday === 0 ? 0 : (6 - weekday + 7) % 7;
    const start = todayStart + untilSaturday * dayMs;
    return { start, end: start + (weekday === 0 ? 1 : 2) * dayMs, label: "в эти выходные" };
  }
  if (/сегодня/iu.test(query)) return { start: todayStart, end: todayStart + dayMs, label: "сегодня" };
  if (/завтра/iu.test(query)) return { start: todayStart + dayMs, end: todayStart + 2 * dayMs, label: "завтра" };

  const weekday = WEEKDAYS.find(({ pattern }) => pattern.test(query));
  if (weekday) {
    const todayWeekday = new Date(Date.UTC(parts.year, parts.month - 1, parts.day)).getUTCDay();
    const offset = (weekday.day - todayWeekday + 7) % 7;
    const start = todayStart + offset * dayMs;
    return { start, end: start + dayMs, label: weekday.label };
  }

  const date = /(?<!\d)(\d{1,2})[./](\d{1,2})(?:[./](\d{2,4}))?(?!\d)/u.exec(query);
  if (date) {
    const day = Number(date[1]);
    const month = Number(date[2]);
    let year = date[3] ? Number(date[3]) : parts.year;
    if (year < 100) year += 2_000;
    let start = localMidnightUtc(year, month, day);
    if (!date[3] && start + dayMs <= todayStart) start = localMidnightUtc(year + 1, month, day);
    if (Number.isFinite(start) && month >= 1 && month <= 12
      && day >= 1 && day <= new Date(Date.UTC(year, month, 0)).getUTCDate()) {
      const label = new Intl.DateTimeFormat("ru-RU", { dateStyle: "long", timeZone: "Europe/Moscow" }).format(start);
      return { start, end: start + dayMs, label };
    }
  }
  return null;
}

function isBroadBrowseQuery(value: string) {
  return semanticTags(value).size === 0
    && /(?:куда\s+(?:сходить|пойти)|чем\s+заняться|что\s+(?:делать|посмотреть)|какие\s+есть\s+мероприятия|найти\s+что[-\s]?нибудь)/iu.test(value);
}

function recentUserQuery(history: readonly AssistantConversationMessage[]) {
  return history.filter((turn) => turn.role === "user").at(-1)?.content ?? "";
}

function previousSearchIntent(history: readonly AssistantConversationMessage[]) {
  const userMessages = history.filter((turn) => turn.role === "user");
  for (let index = userMessages.length - 1; index >= 0; index -= 1) {
    const content = userMessages[index]!.content;
    if (!/^(?:да|давай|ага|конечно|хорошо|согласен|согласна|нет|не надо|не сейчас|пока нет|(?:а\s+)?ещ[её](?:\s+варианты?)?|что[-\s]?нибудь другое|другие варианты|покажи другое)\s*[.!?…]*$/iu.test(content.trim())) {
      return content;
    }
  }
  return recentUserQuery(history);
}

type ShortReplyAction = "expand" | "more" | "decline" | null;

function shortReplyAction(query: string, history: readonly AssistantConversationMessage[]): ShortReplyAction {
  const previousAssistant = history.filter((turn) => turn.role === "assistant").at(-1)?.content ?? "";
  const offeredExpansion = /(?:расшир\p{L}*\s+поиск|друг(?:ой|ую|ие) категори|поискать за предел|показать ещё|посмотреть ещё)/iu.test(previousAssistant);
  const normalized = query.toLocaleLowerCase("ru-RU").replace(/[.!?…]+$/u, "").trim();
  if (offeredExpansion && /^(?:да|давай|ага|конечно|хорошо|согласен|согласна)(?:[,\s].*)?$/iu.test(normalized)) return "expand";
  if (offeredExpansion && /^(?:нет|не надо|не сейчас|пока нет)(?:[,\s].*)?$/iu.test(normalized)) return "decline";
  const hasPriorSearch = history.some((turn) => turn.role === "user"
    && !/^(?:да|давай|ага|конечно|хорошо|согласен|согласна|нет|не надо|не сейчас|пока нет|(?:а\s+)?ещ[её](?:\s+варианты?)?|что[-\s]?нибудь другое|другие варианты|покажи другое)\s*[.!?…]*$/iu.test(turn.content.trim()));
  if (hasPriorSearch && (/^(?:а\s+)?ещ[её](?:\s+варианты?)?\??$/iu.test(normalized)
    || /^(?:что[-\s]?нибудь другое|другие варианты|покажи другое)\??$/iu.test(normalized))) return "more";
  return null;
}

function acceptedSearchExpansion(history: readonly AssistantConversationMessage[]) {
  for (let index = 0; index < history.length - 1; index += 1) {
    const assistant = history[index];
    const user = history[index + 1];
    if (assistant?.role !== "assistant" || user?.role !== "user") continue;
    const offered = /(?:расшир\p{L}*\s+поиск|друг(?:ой|ую|ие) категори|поискать за предел|показать ещё|посмотреть ещё)/iu.test(assistant.content);
    const accepted = /^(?:да|давай|ага|конечно|хорошо|согласен|согласна)\s*[.!?…]*$/iu.test(user.content.trim());
    if (offered && accepted) return true;
  }
  return false;
}

function formatEventTime(eventAt: string) {
  return new Intl.DateTimeFormat("ru-RU", {
    dateStyle: "long",
    timeStyle: "short",
    timeZone: "Europe/Moscow",
  }).format(new Date(eventAt));
}

function normalizedEvidence(entries: AssistantEvidence[], query: string) {
  const queryTokens = new Set(tokens(query));
  const weights: Record<EvidenceField, number> = { title: 3, category: 2, description: 3, event_at: 1, location: 0 };
  return [...entries]
    .map((entry, index) => ({
      entry,
      index,
      score: weights[entry.field] + [...new Set(tokens(entry.text))].filter((token) => queryTokens.has(token)).length * 4,
    }))
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .slice(0, MAX_EVIDENCE_PER_RECOMMENDATION)
    .map(({ entry }) => entry);
}

function verifiedCalmEvidence(query: string, candidate: PreparedCandidate): AssistantEvidence | null {
  if (!CALM_PREFERENCE_PATTERN.test(query) || CALM_NEGATION_PATTERN.test(query)) return null;
  const description = candidate.context.description;
  if (!description || !CALM_DESCRIPTION_PATTERN.test(description)) return null;
  const sentence = description.split(/(?<=[.!?])\s+|\n+/u)
    .find((part) => CALM_DESCRIPTION_PATTERN.test(part));
  const text = sentence?.trim();
  return text ? { field: "description", text: text.slice(0, 200) } : null;
}

function verifiedPreferenceEvidence(
  query: string,
  history: readonly AssistantConversationMessage[],
  candidate: PreparedCandidate,
): AssistantEvidence | null {
  const userContext = [query, ...history.filter((turn) => turn.role === "user").map((turn) => turn.content)]
    .filter((text) => !/(?:не\s+(?:люблю|нравится|хочу|интерес)|без\s+)/iu.test(text))
    .join(" ");
  const preferences = SEMANTIC_GROUPS.filter(({ tag, query: pattern }) => {
    if (!pattern.test(userContext)) return false;
    return candidateSemanticTags(candidate.context).has(tag);
  });
  const description = candidate.context.description;
  if (!description || preferences.length === 0) return null;
  const sentences = description.split(/(?<=[.!?])\s+|\n+/u).map((part) => part.trim()).filter(Boolean);
  for (const sentence of sentences) {
    if (preferences.some(({ event }) => event.test(sentence))) {
      return { field: "description", text: sentence.slice(0, 200) };
    }
  }
  return null;
}

function verifiedDescriptionEvidence(candidate: PreparedCandidate): AssistantEvidence | null {
  const description = candidate.context.description;
  if (!description) return null;
  const sentence = description.split(/(?<=[.!?])\s+|\n+/u).map((part) => part.trim()).find(Boolean);
  return sentence ? { field: "description", text: sentence.slice(0, 200) } : null;
}

function requestedMusicAct(query: string) {
  if (!/(?:концерт|музык|групп|исполнител|артист|рок|поп|джаз|рэп|дидже|фестивал|выступлен)/iu.test(query)) return null;
  const match = MUSIC_ACT_PATTERN.exec(query);
  return match?.[1]?.trim() || match?.[2]?.trim() || match?.[3]?.trim() || null;
}

function candidateContainsMusicAct(candidate: PreparedCandidate, act: string) {
  const actTokens = [...new Set(tokens(act))];
  if (actTokens.length === 0) return false;
  const eventTokens = new Set(tokens([
    candidate.context.title,
    candidate.context.category,
    candidate.context.description ?? "",
  ].join(" ")));
  return actTokens.every((token) => eventTokens.has(token));
}

function isMusicAlternative(query: string, availableCandidates: PreparedCandidate[], candidates: PreparedCandidate[], recommendations: Recommendation[]) {
  const act = requestedMusicAct(query);
  if (!act || availableCandidates.some((candidate) => candidateContainsMusicAct(candidate, act))) return false;
  return recommendations.some(({ event }) => {
    const candidate = candidates.find(({ event: source }) => source.invitation_id === event.invitation_id);
    return candidate !== undefined && candidateSemanticTags(candidate.context).has("music");
  });
}

export function validateAssistantOutput(
  value: unknown,
  candidates: PreparedCandidate[],
  query = "",
  history: readonly AssistantConversationMessage[] = [],
): Recommendation[] {
  if (!isRecord(value)) {
    throw new AssistantOutputError();
  }

  if (!Array.isArray(value.recommendations) || value.recommendations.length > 3) {
    throw new AssistantOutputError();
  }

  const byId = new Map(candidates.map((candidate) => [candidate.context.invitation_id, candidate]));
  const grouped = new Map<string, { candidate: PreparedCandidate; evidence: AssistantEvidence[]; seenTexts: Set<string> }>();
  const seenIds = new Set<string>();

  for (const recommendation of value.recommendations) {
    if (!isRecord(recommendation) || typeof recommendation.invitation_id !== "string") {
      throw new AssistantOutputError();
    }

    const candidate = byId.get(recommendation.invitation_id);
    if (!candidate) throw new AssistantOutputError();
    if (seenIds.has(recommendation.invitation_id) || candidate.excluded || candidate.relevance <= 0) {
      throw new AssistantOutputError();
    }
    seenIds.add(recommendation.invitation_id);

    const group: { candidate: PreparedCandidate; evidence: AssistantEvidence[]; seenTexts: Set<string> } = {
      candidate,
      evidence: [],
      seenTexts: new Set<string>(),
    };
    grouped.set(recommendation.invitation_id, group);

    // A single evidence object is an unambiguous structural normalization.
    const evidence = Array.isArray(recommendation.evidence)
      ? recommendation.evidence
      : isRecord(recommendation.evidence) ? [recommendation.evidence] : null;
    if (!evidence || evidence.length < 1 || evidence.length > MAX_MODEL_EVIDENCE_PER_RECOMMENDATION) throw new AssistantOutputError();
    for (const entry of evidence) {
      if (!isRecord(entry) || typeof entry.field !== "string" || typeof entry.text !== "string"
        || !EVIDENCE_FIELDS.has(entry.field as EvidenceField) || entry.text.length === 0
        || entry.text.length > 200 || entry.text.includes("[")) throw new AssistantOutputError();

      const field = entry.field as EvidenceField;
      const fieldValue = candidate.context[field];
      // Only exact, non-empty excerpts from the sanitized server context can be shown.
      if (typeof fieldValue !== "string" || !fieldValue.includes(entry.text)) throw new AssistantOutputError();
      if (group.seenTexts.has(entry.text)) throw new AssistantOutputError();
      group.seenTexts.add(entry.text);
      group.evidence.push({ field, text: entry.text });
    }
  }

  const result: Recommendation[] = [];
  for (const { candidate, evidence: rawEvidence } of grouped.values()) {
    if (result.length >= 3) break;
    if (rawEvidence.length === 0) continue;
    const calmEvidence = verifiedCalmEvidence(query, candidate);
    const preferenceEvidence = verifiedPreferenceEvidence(query, history, candidate);
    const directEvidence = directTitleMatch(query, candidate.context.title)
      ? verifiedDescriptionEvidence(candidate)
      : null;
    const extraEvidence = preferenceEvidence ?? calmEvidence ?? directEvidence;
    const hasPreferenceEvidence = rawEvidence.some((entry) => entry.field === "description"
      && (preferenceEvidence ? preferenceEvidence.text === entry.text : CALM_DESCRIPTION_PATTERN.test(entry.text)));
    const evidence = normalizedEvidence(
      extraEvidence && !hasPreferenceEvidence ? [...rawEvidence, extraEvidence] : rawEvidence,
      query,
    );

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

function safeSpeechAct(value: unknown): AssistantSpeechAct {
  if (value === "recommend" || value === "alternative" || value === "clarify" || value === "no_match") return value;
  throw new AssistantOutputError();
}

function composeRecommendationMessage(speechAct: AssistantSpeechAct, recommendations: Recommendation[], musicAlternative = false) {
  const first = recommendations[0];
  if (!first) return "Пока не нашёл вариант, который могу уверенно связать с твоим запросом. Хочешь уточнить, что для тебя важнее?";
  const title = first.event.title;
  const reason = first.reason.replace(/[.!?]+$/u, "");
  const openers = speechAct === "alternative" && musicAlternative
    ? ["Концерта именно этого исполнителя среди доступных приглашений пока нет. Но есть музыкальная альтернатива:", "Пока не вижу доступного концерта именно этого исполнителя. Зато есть музыкальная альтернатива:"]
    : speechAct === "alternative"
      ? ["Точного совпадения пока нет, но вот близкий вариант:", "Такого события в подборке не вижу, зато нашёл подходящую альтернативу:"]
    : ["Кажется, тебе может подойти", "Посмотри, может быть, это как раз твой вариант:"];
  const opener = openers[(title.length + reason.length) % openers.length];
  return speechAct === "alternative"
    ? `${opener} «${title}». ${reason}.`
    : `${opener} «${title}»: ${reason}.`;
}

function composeEmptyMessage(
  speechAct: AssistantSpeechAct,
  query: string,
  candidatesExist: boolean,
  dateWindow: DateWindow | null,
  action: ShortReplyAction,
) {
  if (action === "expand") {
    return "Я посмотрел и другие даты и категории, но пока не вижу подходящего свободного приглашения. Расскажи, что тебе хотелось бы найти, и я попробую точнее.";
  }
  if (action === "more") {
    return "Других подходящих приглашений со свободными местами пока не нашлось. Можем попробовать другой интерес или дату.";
  }
  if (speechAct === "clarify") {
    return "Чтобы подобрать точнее, подскажи, что тебе ближе: спокойный отдых, прогулка или что-то активное?";
  }
  if (candidatesExist && PRICE_CONSTRAINT_PATTERN.test(query)) {
    return "В карточках нет подтверждённой стоимости. Могу показать варианты без обещаний по цене — это подойдёт?";
  }
  if (dateWindow) {
    return `В этом временном промежутке подходящих свободных приглашений пока не нашёл. Хочешь, расширю поиск на другие даты и категории?`;
  }
  if (speechAct === "alternative") {
    return "Точного совпадения среди доступных приглашений нет. Расскажи, какая часть запроса для тебя главная, и я поищу близкий вариант.";
  }
  return "Среди доступных приглашений пока не нашёл подходящего. Хочешь, поищу в другой категории?";
}

export async function buildAssistantResult(
  query: string,
  rows: unknown,
  generate: (query: string, candidates: AssistantCandidate[], history: AssistantConversationMessage[]) => Promise<unknown>,
  now = Date.now(),
  historyInput: unknown = [],
  options: AssistantSearchOptions = {},
): Promise<AssistantResult> {
  const safeQuery = sanitizePersonalText(query, MAX_ASSISTANT_QUERY_CHARACTERS);
  const safeHistory = sanitizeAssistantHistory(historyInput);
  if (!safeQuery) {
    return {
      status: "clarification",
      message: "Напишите, какое мероприятие, дата или место вам интересны.",
      recommendations: [],
    };
  }

  const prepared = prepareCandidateSet(rows, safeQuery, now, safeHistory, options);
  const candidates = prepared.candidates;
  if (prepared.availableCount === 0) {
    return {
      status: "no_events",
      message: "Сейчас нет будущих опубликованных мероприятий со свободными местами.",
      recommendations: [],
    };
  }

  const action = shortReplyAction(safeQuery, safeHistory);
  const effectiveQuery = action === "expand" || action === "more" ? previousSearchIntent(safeHistory) : safeQuery;
  if (action === "decline") {
    return {
      status: "no_matches",
      message: "Хорошо, оставим поиск здесь. Если захочешь продолжить, напиши, что тебе интересно.",
      recommendations: [],
    };
  }

  if (PRICE_CONSTRAINT_PATTERN.test([effectiveQuery, ...safeHistory.filter((turn) => turn.role === "user").map((turn) => turn.content)].join(" "))) {
    return {
      status: "clarification",
      message: "В данных «Радара» нет подтверждённой стоимости. Подойдёт вариант, цену которого пока нельзя подтвердить?",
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

  if (candidates.length === 0) {
    const dateWindow = requestedDateWindow(safeQuery, now);
    if (action === "more") {
      return {
        status: "no_matches",
        message: "Других подходящих приглашений со свободными местами пока не осталось. Можешь сменить интерес или дату.",
        recommendations: [],
      };
    }
    if (action === "expand") {
      return {
        status: "no_matches",
        message: "Даже после расширения поиска подходящих свободных приглашений пока не нашёл. Что тебе особенно хотелось бы сделать?",
        recommendations: [],
      };
    }
    return {
      status: "no_matches",
      message: composeEmptyMessage("no_match", safeQuery, prepared.availableCount > 0, dateWindow, action),
      recommendations: [],
    };
  }

  const modelOutput = await generate(action === "expand" || action === "more" ? effectiveQuery : safeQuery, candidates.map(({ context }) => context), safeHistory);
  if (!isRecord(modelOutput)) throw new AssistantOutputError();
  const speechAct = safeSpeechAct(modelOutput.speech_act);
  const evidenceQuery = retrievalText(effectiveQuery, safeHistory);
  let recommendations = validateAssistantOutput(modelOutput, candidates, evidenceQuery, safeHistory);
  let responseSpeechAct = speechAct;
  if (recommendations.length === 0 && (speechAct === "no_match" || speechAct === "clarify")) {
    const directCandidate = candidates.find(({ context, excluded }) => (
      !excluded && directTitleMatch(effectiveQuery, context.title)
    ));
    if (directCandidate) {
      const evidence = [{ field: "title", text: directCandidate.context.title }];
      const preferenceEvidence = verifiedPreferenceEvidence(evidenceQuery, safeHistory, directCandidate);
      const descriptionEvidence = preferenceEvidence ?? verifiedDescriptionEvidence(directCandidate);
      if (descriptionEvidence) evidence.push(descriptionEvidence);
      recommendations = validateAssistantOutput({ recommendations: [{
        invitation_id: directCandidate.context.invitation_id,
        evidence,
      }] }, candidates, evidenceQuery, safeHistory);
      responseSpeechAct = "recommend";
    }
  }
  if (recommendations.length > 0 && responseSpeechAct !== "recommend" && responseSpeechAct !== "alternative") {
    throw new AssistantOutputError();
  }
  if (recommendations.length === 0) {
    return {
      status: "no_matches",
      message: composeEmptyMessage(
        speechAct,
        effectiveQuery,
        candidates.length > 0,
        action === "expand" || (action === "more" && acceptedSearchExpansion(safeHistory))
          ? null
          : requestedDateWindow(effectiveQuery, now),
        action,
      ),
      recommendations: [],
    };
  }
  const musicAlternative = isMusicAlternative(evidenceQuery, prepared.availableCandidates, candidates, recommendations);
  responseSpeechAct = musicAlternative ? "alternative" : responseSpeechAct;
  return {
    status: "recommendations",
    message: composeRecommendationMessage(responseSpeechAct, recommendations, musicAlternative),
    recommendations,
  };
}
