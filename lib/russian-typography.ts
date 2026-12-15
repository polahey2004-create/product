const SHORT_RUSSIAN_WORDS = [
  "из-под",
  "из-за",
  "обо",
  "подо",
  "передо",
  "ото",
  "изо",
  "через",
  "между",
  "кроме",
  "сквозь",
  "среди",
  "ради",
  "вне",
  "без",
  "для",
  "над",
  "перед",
  "под",
  "при",
  "про",
  "или",
  "либо",
  "что",
  "во",
  "ко",
  "со",
  "из",
  "от",
  "до",
  "за",
  "на",
  "по",
  "об",
  "о",
  "к",
  "с",
  "у",
  "и",
  "а",
  "но",
  "да",
  "ни",
  "не",
  "в",
  "же",
  "ли",
  "бы",
].sort((first, second) => second.length - first.length);

const SHORT_RUSSIAN_WORD_PATTERN = new RegExp(
  `(?<![\\p{L}\\p{N}])(${SHORT_RUSSIAN_WORDS.join("|")})[\\t \\u00a0]+(?=\\S)`,
  "giu",
);

/** Adds non-breaking spaces after standalone short Russian words for display. */
export function keepRussianShortWordsTogether(text: string): string {
  return text
    .replace(/(ещё|еще)[\t \u00a0]+(раз)(?=$|[^\p{L}\p{N}])/giu, "$1\u00a0$2")
    .replace(SHORT_RUSSIAN_WORD_PATTERN, "$1\u00a0");
}
