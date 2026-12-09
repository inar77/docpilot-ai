/**
 * Keyword search over the text of documents, tuned for technical documentation:
 * exact codes (F0012, P1120, 6SL3210-1PE21-8UL0), Polish inflection and typing without
 * diacritics. Pure and synchronous: the demo runs it in the browser with no AI and no keys,
 * and the full version uses the same query parsing next to semantic (vector) search.
 */

export type SearchChunk = { id: string; documentId: string; text: string; page?: number | null; locator?: string | null };
export type TermKind = "code" | "number" | "word" | "phrase";
/** One searchable unit of a query. `parts` are folded (lowercase, no diacritics); `label` is the text as typed. */
export type QueryTerm = { label: string; kind: TermKind; parts: string[]; weight: number };
export type Highlight = { start: number; end: number };
/** `text` is an exact slice of the chunk; highlight offsets are relative to it. */
export type Snippet = { text: string; highlights: Highlight[]; truncatedStart: boolean; truncatedEnd: boolean };
export type SearchHit = {
  chunk: SearchChunk; score: number;
  /** Share (0–1) of the query's weight found in this chunk. */
  coverage: number;
  /** Labels of the query terms found in this chunk, in query order. */
  matched: string[];
  /** True when the chunk contains one of the codes or longer numbers from the query. */
  exact: boolean;
  snippet: Snippet;
  /** The sentence around the strongest match: an exact substring of the chunk text, usable as a citation. */
  quote: string;
};
/** `codes`: codes and longer numbers asked for; `missing` and `missingCodes`: those found in no chunk at all. */
export type SearchResult = { terms: QueryTerm[]; hits: SearchHit[]; total: number; codes: string[]; missing: string[]; missingCodes: string[] };
export type DocumentMatch = { documentId: string; score: number; count: number; hits: SearchHit[] };
export type DocumentSearchResult = { terms: QueryTerm[]; documents: DocumentMatch[]; codes: string[]; missing: string[]; missingCodes: string[] };
export type SearchOptions = {
  documentIds?: Iterable<string>; limit?: number; snippetTokens?: number;
  /** Drop chunks that hold less than this share (0–1) of the query. */
  minCoverage?: number;
  /** When the query names codes that the documents contain, keep only chunks with one of them. */
  requireExact?: boolean;
};
export type SearchIndex = { readonly chunks: readonly IndexedChunk[] };

/** `lineStart`: only spaces or punctuation stand between the token and the previous line break (table rows, lists, headings). */
type Token = { value: string; start: number; end: number; lineStart: boolean };
type IndexedChunk = { chunk: SearchChunk; tokens: Token[] };
type Match = { term: number; index: number; length: number; strength: number };
type Ranked = { entry: IndexedChunk; matches: Match[]; score: number; coverage: number; exact: boolean };

const K1 = 1.2;
const B = 0.75;
/**
 * Codes are rare and either present or not: a long page that defines F0012 must not lose to a short line that
 * mentions it in passing, so their weight depends little on the length of the chunk.
 */
const CODE_B = 0.2;
const WEIGHTS: Record<TermKind, number> = { code: 2.2, number: 1.6, word: 1, phrase: 0.6 };
/** Chunks that contain none of the query's codes rank far below those that do. */
const CODE_MISS_PENALTY = 0.35;
/** A code that opens a line is usually being defined (a row of an error-code or parameter table), not just mentioned. */
const LINE_START_BONUS = 2;
const MAX_TERMS = 12;
const MAX_QUOTE = 320;
const JOINED_CODE_MIN = 8;

const FOLD_EXCEPTIONS: Record<string, string> = { "ł": "l", "Ł": "l", "ß": "s", "ø": "o", "Ø": "o", "đ": "d", "Đ": "d", "ı": "i" };

/**
 * Lowercases and strips diacritics (ą→a, ł→l, Ó→o) one UTF-16 unit at a time,
 * so every index in the result points at the same character of the source.
 */
export function fold(text: string): string {
  let result = "";
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    const code = char.charCodeAt(0);
    if (code < 0x80) { result += code >= 0x41 && code <= 0x5a ? String.fromCharCode(code | 0x20) : char; continue; }
    const exception = FOLD_EXCEPTIONS[char];
    if (exception) { result += exception; continue; }
    const lower = char.toLowerCase();
    result += (lower.length === 1 ? lower : char).normalize("NFD")[0];
  }
  return result;
}

function tokenize(folded: string): Token[] {
  const tokens: Token[] = [];
  let previousEnd = 0;
  for (const match of folded.matchAll(/[a-z0-9]+/g)) {
    const gap = folded.slice(previousEnd, match.index);
    const lineStart = tokens.length === 0 ? !/[a-z0-9]/.test(gap) : gap.includes("\n");
    tokens.push({ value: match[0], start: match.index, end: match.index + match[0].length, lineStart });
    previousEnd = match.index + match[0].length;
  }
  return tokens;
}

export function createIndex(chunks: Iterable<SearchChunk>): SearchIndex {
  return { chunks: Array.from(chunks, chunk => ({ chunk, tokens: tokenize(fold(chunk.text)) })) };
}

const STOPWORDS = new Set((
  "a aby ale albo az bez beda bedzie bo by byc byl byla byly bylo ci co czy dla do gdy gdzie go i ich ile im ja jak jaka jaki jakie jakiej jakim jako " +
  "je jego jej jest jestem jesli jezeli juz kiedy ktora ktore ktorego ktorej ktory ktorych ktorym lub ma maja mam mi mnie moge moze mozna na nad nam " +
  "nas nie niz o od oraz po pod podaj pokaz potrzebuje powinien powinna powinno powinny prosze przez przy sa sie ta tak tam te tego tej ten to tu ty " +
  "tym u w we wiec wszystko z za ze zeby znajde znajduje znalezc an and are for in is of on or the to what where which with"
).split(" "));

/** Longest first. A few endings swap a consonant back: parametrze→parametr, napędzie→napęd, schemacie→schemat, punkcie→punkt. */
const ENDINGS: [string, string][] = [
  ["owaniem", ""], ["owania", ""], ["owanie", ""], ["owaniu", ""],
  ["aniem", ""], ["eniem", ""], ["owego", ""], ["owemu", ""], ["owych", ""], ["owymi", ""],
  ["dzie", "d"], ["acie", "at"], ["kcie", "kt"], ["owac", ""], ["ania", ""], ["anie", ""], ["aniu", ""], ["enia", ""], ["enie", ""], ["eniu", ""], ["owej", ""], ["owym", ""],
  ["rze", "r"], ["ach", ""], ["ami", ""], ["iem", ""], ["owi", ""], ["ego", ""], ["emu", ""], ["ych", ""], ["ich", ""], ["ymi", ""], ["imi", ""], ["iej", ""],
  ["owy", ""], ["owa", ""], ["owe", ""], ["uje", ""], ["uja", ""],
  ["ej", ""], ["em", ""], ["om", ""], ["ow", ""], ["ie", ""], ["ia", ""], ["iu", ""], ["ii", ""], ["ym", ""], ["im", ""], ["ac", ""], ["ic", ""], ["yc", ""], ["ec", ""], ["en", ""],
  ["a", ""], ["e", ""], ["i", ""], ["o", ""], ["u", ""], ["y", ""]
];

/** Light Polish stemmer for folded words: rampy, rampie, rampę → ramp; parametrów, parametrze → parametr. */
export function stem(word: string): string {
  if (word.length < 4) return word;
  for (const [ending, replacement] of ENDINGS) {
    if (word.endsWith(ending) && word.length - ending.length + replacement.length >= 3) return word.slice(0, -ending.length) + replacement;
  }
  return word;
}

const isNumeric = (value: string) => /^\d+$/.test(value);
const hasDigit = (value: string) => /\d/.test(value);
/** Recall form used by the database keys: every run of digits without leading zeros (F0012 → f12). */
const canonical = (value: string) => value.replace(/\d+/g, digits => digits.replace(/^0+(?=\d)/, ""));
/**
 * Leading zeros do not change a number of at least two significant digits: F0012 = F012 = F12, 0012 = 12.
 * A single digit is too ambiguous: fault F0001 is not fuse F1.
 */
const sameNumber = (a: string, b: string) => { const x = a.replace(/^0+/, ""), y = b.replace(/^0+/, ""); return x === y && x.length >= 2; };
const SIMPLE_CODE = /^([a-z]+)(\d+)$/;
/** Codes and longer numbers must match literally; a chunk without them is not about the question. */
const isExact = (term: QueryTerm) => term.kind === "code" || (term.kind === "number" && term.parts[0].length >= 3);

/** ą/ę alternation that survives stemming: błąd ~ błędu. */
function vowelSwap(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let differences = 0;
  for (let i = 0; i < a.length; i++) {
    if (a[i] === b[i]) continue;
    if (++differences > 1 || !((a[i] === "a" && b[i] === "e") || (a[i] === "e" && b[i] === "a"))) return false;
  }
  return differences === 1;
}

function wordStrength(word: string, wordStem: string, token: string): number {
  if (token === word) return 1;
  if (!/^[a-z]+$/.test(token)) return 0;
  const tokenStem = stem(token);
  if (tokenStem === wordStem) return 0.85;
  // A stem one letter longer is another word more often than another form: lista is not listwa.
  if (wordStem.length >= 4 && vowelSwap(tokenStem, wordStem)) return 0.7;
  return word.length >= 4 && token.startsWith(word) ? 0.65 : 0;
}

function numberStrength(number: string, token: string): number {
  if (token === number) return 1;
  const runs = token.match(/\d+/g);
  if (!runs || runs.length !== 1) return 0;
  // Only a number typed like a code (three digits or a leading zero) may ignore zeros: "0012" finds F12, "12" does not find F0012.
  const loose = number.length >= 3 || number.startsWith("0");
  if (isNumeric(token)) return loose && sameNumber(token, number) ? 0.85 : 0;
  if (runs[0] === number) return 0.8;
  return loose && sameNumber(runs[0], number) ? 0.75 : 0;
}

function codeStrength(code: string, token: string): number {
  if (token === code) return 1;
  const a = SIMPLE_CODE.exec(code), b = SIMPLE_CODE.exec(token);
  return a && b && a[1] === b[1] && sameNumber(a[2], b[2]) ? 0.9 : 0;
}

/**
 * Splits a question into terms. Compounds with digits stay whole (6SL3210-1PE21-8UL0, X1:3);
 * compounds of words (ACC/DEC) become separate words plus a phrase bonus.
 */
export function parseQuery(query: string): QueryTerm[] {
  const source = query.slice(0, 500);
  const folded = fold(source);
  const terms: QueryTerm[] = [];
  const seen = new Set<string>();
  const add = (kind: TermKind, parts: string[], label: string) => {
    const key = `${kind}:${parts.join(" ")}`;
    if (seen.has(key) || terms.length >= MAX_TERMS) return;
    seen.add(key);
    terms.push({ label, kind, parts, weight: WEIGHTS[kind] });
  };
  for (const match of folded.matchAll(/[a-z0-9]+(?:[-./:_][a-z0-9]+)*/g)) {
    const value = match[0];
    const parts = value.split(/[-./:_]/);
    if (parts.length > 1 && hasDigit(value)) { add("code", parts, source.slice(match.index, match.index + value.length)); continue; }
    const words: string[] = [];
    let offset = match.index;
    for (const part of parts) {
      const label = source.slice(offset, offset + part.length);
      offset += part.length + 1;
      if (isNumeric(part)) { if (part.length >= 2) add("number", [part], label); }
      else if (hasDigit(part)) add("code", [part], label);
      else if (part.length >= 2 && !STOPWORDS.has(part)) { add("word", [part], label); words.push(part); }
    }
    if (words.length > 1) add("phrase", words, source.slice(match.index, match.index + value.length));
  }
  return terms;
}

type Matcher = (tokens: Token[]) => Omit<Match, "term">[];

function createMatcher(term: QueryTerm): Matcher {
  const strength = (part: string): ((token: string) => number) => {
    if (term.kind === "number") return token => numberStrength(part, token);
    if (term.kind === "code") return token => codeStrength(part, token);
    const partStem = stem(part);
    if (term.kind === "phrase") return token => { const value = wordStrength(part, partStem, token); return value >= 0.85 ? value : 0; };
    return token => wordStrength(part, partStem, token);
  };
  const scorers = term.parts.map(part => {
    const score = strength(part);
    const cache = new Map<string, number>();
    return (token: string) => { let value = cache.get(token); if (value === undefined) cache.set(token, value = score(token)); return value; };
  });
  if (scorers.length === 1) {
    const [score] = scorers;
    return tokens => {
      const found: Omit<Match, "term">[] = [];
      tokens.forEach((token, index) => { const value = score(token.value); if (value > 0) found.push({ index, length: 1, strength: value }); });
      return found;
    };
  }
  const joined = term.parts.join("");
  // Only long part numbers may also be written without separators (6SL32101PE218UL0); X1:3 is not X13 and 2.5 is not 25.
  const matchJoined = term.kind === "code" && joined.length >= JOINED_CODE_MIN;
  return tokens => {
    const found: Omit<Match, "term">[] = [];
    for (let i = 0; i < tokens.length; i++) {
      if (matchJoined) {
        const whole = codeStrength(joined, tokens[i].value);
        if (whole > 0) { found.push({ index: i, length: 1, strength: whole }); continue; }
      }
      if (i + scorers.length > tokens.length) continue;
      let value = 1;
      for (let j = 0; j < scorers.length && value > 0; j++) {
        if (j > 0 && tokens[i + j].start - tokens[i + j - 1].end > 3) value = 0;
        else value = Math.min(value, scorers[j](tokens[i + j].value));
      }
      if (value > 0) { found.push({ index: i, length: scorers.length, strength: value }); i += scorers.length - 1; }
    }
    return found;
  };
}

function rank(index: SearchIndex, terms: QueryTerm[], documentIds?: Iterable<string>) {
  const allowed = documentIds ? new Set(documentIds) : null;
  const pool = allowed ? index.chunks.filter(entry => allowed.has(entry.chunk.documentId)) : index.chunks;
  const matchers = terms.map(createMatcher);
  const perChunk = pool.map(entry => matchers.flatMap((matcher, term) => matcher(entry.tokens).map(match => ({ ...match, term }))));
  const frequency = terms.map((_, term) => perChunk.reduce((count, matches) => count + (matches.some(match => match.term === term) ? 1 : 0), 0));
  const total = pool.length;
  const averageLength = pool.reduce((sum, entry) => sum + entry.tokens.length, 0) / Math.max(1, total) || 1;
  const mass = terms.map((term, i) => term.weight * Math.log(1 + (total - frequency[i] + 0.5) / (frequency[i] + 0.5)));
  // A code found nowhere is reported in `missingCodes` and does not lower the coverage of chunks with the other codes;
  // a missing word does, so a question about something the documents never mention stays uncovered.
  const counted = terms.map((term, i) => term.kind !== "phrase" && !(isExact(term) && !frequency[i]));
  const coreMass = terms.reduce((sum, _, i) => counted[i] ? sum + mass[i] : sum, 0);
  const codesPresent = terms.some((term, i) => isExact(term) && frequency[i] > 0);
  const ranked: Ranked[] = [];
  pool.forEach((entry, i) => {
    const matches = perChunk[i];
    if (!matches.length) return;
    const termFrequency = new Map<number, number>();
    const best = new Map<number, number>();
    for (const match of matches) {
      const bonus = isExact(terms[match.term]) && entry.tokens[match.index].lineStart ? LINE_START_BONUS : 0;
      termFrequency.set(match.term, (termFrequency.get(match.term) ?? 0) + match.strength * (1 + bonus));
      best.set(match.term, Math.max(best.get(match.term) ?? 0, match.strength));
    }
    const relativeLength = entry.tokens.length / averageLength;
    const wordNorm = K1 * (1 - B + B * relativeLength), codeNorm = K1 * (1 - CODE_B + CODE_B * relativeLength);
    let score = 0, covered = 0, exact = false;
    for (const [term, tf] of termFrequency) {
      score += mass[term] * tf * (K1 + 1) / (tf + (isExact(terms[term]) ? codeNorm : wordNorm));
      if (counted[term]) covered += mass[term] * best.get(term)!;
      if (isExact(terms[term])) exact = true;
    }
    const coverage = coreMass ? Math.min(1, covered / coreMass) : 0;
    score *= 0.25 + 0.75 * coverage;
    if (codesPresent && !exact) score *= CODE_MISS_PENALTY;
    ranked.push({ entry, matches, score, coverage, exact });
  });
  ranked.sort((a, b) => b.score - a.score);
  const missing = terms.filter((term, i) => term.kind !== "phrase" && !frequency[i]).map(term => term.label);
  const codes = terms.filter(isExact).map(term => term.label);
  const missingCodes = terms.filter((term, i) => isExact(term) && !frequency[i]).map(term => term.label);
  return { ranked, mass, codes, missing, missingCodes, codesPresent };
}

function kept(ranked: Ranked[], options: SearchOptions, codesPresent: boolean): Ranked[] {
  const minCoverage = options.minCoverage ?? 0, requireExact = options.requireExact && codesPresent;
  return minCoverage || requireExact ? ranked.filter(item => item.coverage >= minCoverage && (!requireExact || item.exact)) : ranked;
}

const ABBREVIATIONS = new Set(["al", "dot", "ew", "godz", "in", "itd", "itp", "jw", "maks", "max", "min", "nr", "np", "ok", "pkt", "por", "poz", "rys", "s", "str", "tab", "tj", "tzn", "tzw", "ul", "ust", "wg", "zob"]);

/** True when a sentence ends right after text[i]. Dots inside codes, numbers and abbreviations do not count. */
function endsSentence(text: string, i: number): boolean {
  const char = text[i];
  if (char === "\n") return text[i + 1] === "\n";
  if (char !== "." && char !== "!" && char !== "?") return false;
  if (i + 1 < text.length && !/\s/.test(text[i + 1])) return false;
  if (char === ".") {
    const word = /\p{L}+$/u.exec(text.slice(Math.max(0, i - 8), i))?.[0];
    // "s. 12" and "np. P1120" continue the sentence; a unit after a number ends one: "wynosi 10 s. Zmiana…".
    if (word && ABBREVIATIONS.has(fold(word))) return /\d\s*$/.test(text.slice(Math.max(0, i - word.length - 3), i - word.length)) && /^\s+\p{Lu}/u.test(text.slice(i + 1, i + 4));
  }
  return true;
}
/** [start, end) of every sentence, heading and table row, without surrounding whitespace. */
function sentenceSpans(text: string): [number, number][] {
  const spans: [number, number][] = [];
  let start = 0;
  const push = (end: number) => {
    let a = start, b = end;
    while (a < b && /\s/.test(text[a])) a++;
    while (b > a && /\s/.test(text[b - 1])) b--;
    if (b > a) spans.push([a, b]);
  };
  for (let i = 0; i < text.length; i++) if (endsSentence(text, i)) { push(i + 1); start = i + 1; }
  push(text.length);
  return spans;
}
/** At most MAX_QUOTE characters of text[a, b) around [anchorStart, anchorEnd), cut between words. */
function clip(text: string, a: number, b: number, anchorStart: number, anchorEnd: number): string {
  if (b - a <= MAX_QUOTE) return text.slice(a, b);
  let start = Math.max(a, Math.min(b - MAX_QUOTE, anchorStart - Math.floor((MAX_QUOTE - (anchorEnd - anchorStart)) / 2)));
  let end = Math.min(b, start + MAX_QUOTE);
  if (start > a) { const space = text.indexOf(" ", start); if (space >= 0 && space < anchorStart) start = space + 1; }
  if (end < b) { const space = text.lastIndexOf(" ", end); if (space > anchorEnd) end = space; }
  return text.slice(start, end).trim();
}

function excerpt(entry: IndexedChunk, matches: Match[], mass: number[], size: number): { snippet: Snippet; quote: string } {
  const { tokens } = entry;
  const text = entry.chunk.text;
  const sorted = [...matches].sort((a, b) => a.index - b.index || b.length - a.length);
  // The window of at most `size` tokens that holds the most (weighted, distinct) query terms.
  let best = { from: sorted[0].index, to: sorted[0].index + sorted[0].length - 1, value: -1 };
  for (let a = 0; a < sorted.length; a++) {
    const seen = new Map<number, number>();
    let to = -1;
    for (let b = a; b < sorted.length; b++) {
      const end = sorted[b].index + sorted[b].length - 1;
      if (end - sorted[a].index >= size) break;
      to = Math.max(to, end);
      seen.set(sorted[b].term, Math.max(seen.get(sorted[b].term) ?? 0, sorted[b].strength));
      let value = (b - a) * 0.01;
      for (const [term, strength] of seen) value += mass[term] * strength;
      if (value > best.value) best = { from: sorted[a].index, to, value };
    }
  }
  // The snippet starts at the sentence with the first match and runs on through its paragraph (or table row)
  // while it fits in `size` tokens; a blank line ends a paragraph. A sentence too long for the budget is cut between words.
  const spans = sentenceSpans(text);
  const spanTokens = spans.map(() => 0), spanOfToken = tokens.map(() => -1);
  for (let t = 0, s = 0; t < tokens.length; t++) {
    while (s < spans.length - 1 && tokens[t].start >= spans[s][1]) s++;
    spanOfToken[t] = s; spanTokens[s]++;
  }
  const blankLineBetween = (a: number, b: number) => /\n[^\S\n]*\n/.test(text.slice(spans[a][1], spans[b][0]));
  let first = spanOfToken[best.from], last = spanOfToken[best.to];
  let used = 0;
  for (let i = first; i <= last; i++) used += spanTokens[i];
  let start: number, end: number;
  if (used <= size) {
    while (last + 1 < spans.length && !blankLineBetween(last, last + 1) && used + spanTokens[last + 1] <= size) used += spanTokens[++last];
    while (first > 0 && !blankLineBetween(first - 1, first) && used + spanTokens[first - 1] <= size) used += spanTokens[--first];
    start = spans[first][0]; end = spans[last][1];
  } else {
    let from = best.from, to = best.to;
    while (to - from + 1 < size && (from > 0 || to < tokens.length - 1)) {
      if (from > 0 && (best.from - from <= to - best.to || to >= tokens.length - 1)) from--; else to++;
    }
    start = tokens[from].start; end = tokens[to].end;
  }
  const highlights: Highlight[] = [];
  for (const match of sorted) {
    const matchStart = tokens[match.index].start - start, matchEnd = tokens[match.index + match.length - 1].end - start;
    if (matchStart < 0 || matchEnd > end - start) continue;
    const last = highlights[highlights.length - 1];
    if (last && matchStart <= last.end) last.end = Math.max(last.end, matchEnd);
    else highlights.push({ start: matchStart, end: matchEnd });
  }
  const snippet = { text: text.slice(start, end), highlights, truncatedStart: /\S/.test(text.slice(0, start)), truncatedEnd: /\S/.test(text.slice(end)) };

  // The quote is the sentence (or table row) that holds the most of the query; a full sentence beats a heading with the same words.
  let quote = snippet.text, quoteValue = -1;
  for (const [a, b] of spans) {
    const inside = sorted.filter(match => tokens[match.index].start >= a && tokens[match.index + match.length - 1].end <= b);
    if (!inside.length) continue;
    const seen = new Map<number, number>();
    for (const match of inside) seen.set(match.term, Math.max(seen.get(match.term) ?? 0, match.strength));
    let value = inside.length * 0.001 + (/[.!?]$/.test(text.slice(a, b)) ? 0.01 : 0);
    for (const [term, strength] of seen) value += mass[term] * strength;
    if (value <= quoteValue) continue;
    const anchor = inside.reduce((x, y) => mass[y.term] * y.strength > mass[x.term] * x.strength ? y : x);
    quoteValue = value;
    quote = clip(text, a, b, tokens[anchor.index].start, tokens[anchor.index + anchor.length - 1].end);
  }
  return { snippet, quote };
}

function toHit(ranked: Ranked, terms: QueryTerm[], mass: number[], size: number): SearchHit {
  const found = new Set(ranked.matches.map(match => match.term));
  const matched = terms.filter((term, i) => term.kind !== "phrase" && found.has(i)).map(term => term.label);
  return { chunk: ranked.entry.chunk, score: ranked.score, coverage: ranked.coverage, matched, exact: ranked.exact, ...excerpt(ranked.entry, ranked.matches, mass, size) };
}

function vowelVariants(value: string): string[] {
  const variants: string[] = [];
  for (let i = 0; i < value.length; i++) {
    if (value[i] === "a" || value[i] === "e") variants.push(value.slice(0, i) + (value[i] === "a" ? "e" : "a") + value.slice(i + 1));
  }
  return variants;
}

/**
 * Candidate query for Postgres: `tsquery` runs against to_tsvector('simple', docpilot_fold(content))
 * and `keys` against docpilot_code_keys(content). Together they match every chunk `search` would match
 * (and some more), so the database finds candidates by index and `search` ranks them and cuts snippets
 * exactly as in the demo. Lexemes are folded to [a-z0-9], so the string needs no escaping.
 */
export function databaseQuery(query: string | QueryTerm[]): { tsquery: string; keys: string[] } {
  const terms = typeof query === "string" ? parseQuery(query) : query;
  const clauses = new Set<string>();
  const keys = new Set<string>();
  for (const term of terms) {
    const [first] = term.parts;
    if (term.kind === "word") {
      const wordStem = stem(first);
      // One letter shorter than the stem also covers stems rebuilt with a consonant: schemacie → schemat.
      const prefix = wordStem.length >= 5 ? wordStem.slice(0, -1) : wordStem;
      for (const variant of [prefix, ...(wordStem.length >= 4 ? vowelVariants(prefix) : [])]) clauses.add(`${variant}:*`);
    } else if (term.kind === "number") {
      clauses.add(first);
      keys.add(canonical(first));
      keys.add(`#${canonical(first)}`);
    } else if (term.kind === "code") {
      clauses.add(term.parts.length > 1 ? `(${term.parts.join(" <-> ")})` : first);
      const joined = term.parts.join("");
      if (term.parts.length === 1 || joined.length >= JOINED_CODE_MIN) keys.add(canonical(joined));
    }
  }
  return { tsquery: [...clauses].join(" | "), keys: [...keys] };
}

/** Ranked chunks (PDF pages, DOCX paragraphs) for a query, best first. */
export function search(index: SearchIndex, query: string, options: SearchOptions = {}): SearchResult {
  const terms = parseQuery(query);
  if (!terms.length) return { terms, hits: [], total: 0, codes: [], missing: [], missingCodes: [] };
  const { ranked: all, mass, codes, missing, missingCodes, codesPresent } = rank(index, terms, options.documentIds);
  const ranked = kept(all, options, codesPresent);
  const hits = ranked.slice(0, options.limit ?? 20).map(item => toHit(item, terms, mass, options.snippetTokens ?? 32));
  return { terms, hits, total: ranked.length, codes, missing, missingCodes };
}

/** Documents that contain the query, best first, each with its best few chunks and the number of matching chunks. */
export function searchDocuments(index: SearchIndex, query: string, options: SearchOptions & { perDocument?: number } = {}): DocumentSearchResult {
  const terms = parseQuery(query);
  if (!terms.length) return { terms, documents: [], codes: [], missing: [], missingCodes: [] };
  const { ranked, mass, codes, missing, missingCodes, codesPresent } = rank(index, terms, options.documentIds);
  const perDocument = options.perDocument ?? 3;
  const groups = new Map<string, Ranked[]>();
  for (const item of kept(ranked, options, codesPresent)) {
    const list = groups.get(item.entry.chunk.documentId);
    if (list) list.push(item); else groups.set(item.entry.chunk.documentId, [item]);
  }
  const documents = Array.from(groups, ([documentId, items]) => ({
    documentId,
    score: items[0].score + 0.1 * items.slice(1, 5).reduce((sum, item) => sum + item.score, 0),
    count: items.length,
    hits: items.slice(0, perDocument).map(item => toHit(item, terms, mass, options.snippetTokens ?? 32))
  })).sort((a, b) => b.score - a.score);
  return { terms, documents: documents.slice(0, options.limit ?? 50), codes, missing, missingCodes };
}
