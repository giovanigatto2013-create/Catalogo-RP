import { normalizeText } from './parser';

export interface VocabularyEntry {
  id: string;
  text: string;
  type: 'word' | 'phrase';
  frequency: number;
  lastUsedAt: number;
  createdAt: number;
}

export interface VocabularyConfig {
  enabled: boolean;
  maxEntries: number;
}

export interface VocabularySuggestion {
  entry: VocabularyEntry;
  matchMode: 'full_prefix' | 'tail_prefix' | 'word_prefix' | 'substring';
  score: number;
}

const VOCAB_STORAGE_BASE_KEY = 'catalogo_reval_smart_vocabulary_v1';
const VOCAB_CONFIG_BASE_KEY = 'catalogo_reval_smart_vocabulary_config_v1';
const ACTIVE_USER_KEY = 'catalogo_reval_active_user_id';

export const VOCAB_UPDATED_EVENT = 'catalogo_reval_vocab_updated';
export const VOCAB_CONFIG_CHANGED_EVENT = 'catalogo_reval_vocab_config_changed';

const DEFAULT_CONFIG: VocabularyConfig = {
  enabled: true,
  maxEntries: 1500,
};

// Common short Portuguese connectors/stopwords that should not be saved as standalone entries
const STOPWORDS = new Set([
  'a', 'o', 'e', 'as', 'os', 'ao', 'aos', 'da', 'de', 'do', 'das', 'dos',
  'em', 'na', 'no', 'nas', 'nos', 'um', 'uma', 'uns', 'umas', 'por', 'pro',
  'pra', 'para', 'com', 'sem', 'sob', 'que', 'quem', 'qual', 'onde', 'como',
  'mas', 'nem', 'ou', 'se', 'ja', 'nao', 'sim', 'ele', 'ela', 'eles', 'elas',
  'meu', 'minha', 'seu', 'sua', 'seus', 'suas', 'este', 'esta', 'esse', 'essa',
  'isto', 'isso', 'aquilo', 'ate', 'entre', 'apos', 'sobre', 'the', 'and', 'for',
]);

// Spreadsheet errors or technical placeholders to never learn
const SYSTEM_TOKENS = new Set([
  'null', 'undefined', 'nan', 'true', 'false', 'object', 'function',
  'na', 'n/a', 'ref', 'valor', 'value', 'erro', 'error',
]);

// Basic profanity / inadequate terms filter (normalized)
const BLOCKED_TERMS = new Set([
  'porra', 'caralho', 'puta', 'puto', 'merda', 'bosta', 'cuzao', 'cuzona',
  'foda', 'foder', 'fodase', 'fdp', 'vsf', 'pqp', 'kct', 'cacete', 'buceta',
  'piroca', 'pau', 'rola', 'viado', 'bicha', 'arrombado', 'desgraca', 'desgracado',
  'imbecil', 'idiota', 'otario', 'otaria', 'corno', 'corna', 'vagabundo', 'vagabunda',
  'piranha', 'vadia', 'safado', 'safada', 'babaca', 'trouxa', 'escroto', 'escrota',
  'boquete', 'punheta', 'siririca', 'xereca', 'xota', 'grelo', 'cu',
]);

/**
 * Resolves the isolated storage scope key for the current user (supports multi-user isolation).
 */
export function resolveVocabularyUserScope(userId?: string): string {
  if (userId && userId.trim()) {
    return userId.trim().replace(/[^a-zA-Z0-9_-]/g, '_');
  }
  try {
    const storedUser = localStorage.getItem(ACTIVE_USER_KEY);
    if (storedUser && storedUser.trim()) {
      return storedUser.trim().replace(/[^a-zA-Z0-9_-]/g, '_');
    }
  } catch {
    // ignore
  }
  return 'default';
}

function getVocabStorageKey(userId?: string): string {
  const scope = resolveVocabularyUserScope(userId);
  return scope === 'default' ? VOCAB_STORAGE_BASE_KEY : `${VOCAB_STORAGE_BASE_KEY}_${scope}`;
}

function getConfigStorageKey(userId?: string): string {
  const scope = resolveVocabularyUserScope(userId);
  return scope === 'default' ? VOCAB_CONFIG_BASE_KEY : `${VOCAB_CONFIG_BASE_KEY}_${scope}`;
}

export function normalizeVocabKey(text: string): string {
  return normalizeText(text).replace(/\s+/g, ' ').trim();
}

function cleanDisplayToken(raw: string): string {
  return raw
    .replace(/^[\s.,;:!?()[\]{}"'`~*<>|/\\+=_-]+/, '')
    .replace(/[\s.,;:!?()[\]{}"'`~*<>|/\\+=_-]+$/, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function isInadequateContent(text: string): boolean {
  const cleaned = cleanDisplayToken(text);
  if (!cleaned) return true;

  // Reject emails, URLs, paths, spreadsheet formula errors
  if (/[@]|https?:\/\/|www\.|^#/i.test(cleaned)) return true;

  // Must contain at least one alphabetical sequence of >= 2 chars
  if (!/[a-zA-ZÀ-ÿ]{2,}/.test(cleaned)) return true;

  // Reject strings where digits dominate letters (e.g. barcodes, phones, codes like "051390", "7891234a")
  const lettersCount = (cleaned.match(/[a-zA-ZÀ-ÿ]/g) || []).length;
  const digitsCount = (cleaned.match(/\d/g) || []).length;
  if (digitsCount > 0 && digitsCount >= lettersCount) return true;

  // Reject repeated character gibberish (e.g., "aaaa", "kkkkkk")
  if (/(.)\1{3,}/i.test(cleaned)) return true;

  const norm = normalizeVocabKey(cleaned);
  if (!norm) return true;
  if (SYSTEM_TOKENS.has(norm)) return true;

  const words = norm.split(/\s+/);
  for (const w of words) {
    if (BLOCKED_TERMS.has(w)) return true;
  }

  return false;
}

export function isEligibleWord(rawWord: string): boolean {
  const cleaned = cleanDisplayToken(rawWord);
  if (cleaned.length < 3 || cleaned.length > 40) return false;
  if (cleaned.includes(' ')) return false;
  if (isInadequateContent(cleaned)) return false;

  const norm = normalizeVocabKey(cleaned);
  if (STOPWORDS.has(norm)) return false;

  return true;
}

export function isEligiblePhrase(rawPhrase: string): boolean {
  const cleaned = cleanDisplayToken(rawPhrase);
  if (cleaned.length < 5 || cleaned.length > 64) return false;

  const words = cleaned.split(/\s+/).filter(Boolean);
  if (words.length < 2 || words.length > 6) return false;

  // First and last words of a learned expression must be meaningful content words
  const firstNorm = normalizeVocabKey(cleanDisplayToken(words[0]));
  const lastNorm = normalizeVocabKey(cleanDisplayToken(words[words.length - 1]));

  if (!firstNorm || firstNorm.length < 2 || STOPWORDS.has(firstNorm)) return false;
  if (!lastNorm || lastNorm.length < 2 || STOPWORDS.has(lastNorm)) return false;

  // Ensure the phrase isn't predominantly numeric or blocked
  if (isInadequateContent(cleaned)) return false;

  // At least two words must contain >= 2 letters
  const alphaWords = words.filter((w) => /[a-zA-ZÀ-ÿ]{2,}/.test(w));
  if (alphaWords.length < 2) return false;

  return true;
}

export function getVocabularyConfig(userId?: string): VocabularyConfig {
  try {
    const raw = localStorage.getItem(getConfigStorageKey(userId));
    if (!raw) return { ...DEFAULT_CONFIG };
    const parsed = JSON.parse(raw);
    return {
      enabled: typeof parsed.enabled === 'boolean' ? parsed.enabled : DEFAULT_CONFIG.enabled,
      maxEntries:
        typeof parsed.maxEntries === 'number' && parsed.maxEntries >= 100
          ? parsed.maxEntries
          : DEFAULT_CONFIG.maxEntries,
    };
  } catch {
    return { ...DEFAULT_CONFIG };
  }
}

export function setVocabularyConfig(
  patch: Partial<VocabularyConfig>,
  userId?: string
): VocabularyConfig {
  const next = { ...getVocabularyConfig(userId), ...patch };
  try {
    localStorage.setItem(getConfigStorageKey(userId), JSON.stringify(next));
    window.dispatchEvent(new CustomEvent(VOCAB_CONFIG_CHANGED_EVENT, { detail: next }));
  } catch (err) {
    console.warn('[SmartVocabulary] Falha ao salvar configuração:', err);
  }
  return next;
}

export function loadVocabulary(userId?: string): VocabularyEntry[] {
  try {
    const raw = localStorage.getItem(getVocabStorageKey(userId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (e): e is VocabularyEntry =>
        Boolean(e) &&
        typeof e.id === 'string' &&
        typeof e.text === 'string' &&
        typeof e.frequency === 'number' &&
        typeof e.lastUsedAt === 'number'
    );
  } catch {
    return [];
  }
}

function saveVocabulary(entries: VocabularyEntry[], userId?: string): void {
  try {
    localStorage.setItem(getVocabStorageKey(userId), JSON.stringify(entries));
    window.dispatchEvent(new CustomEvent(VOCAB_UPDATED_EVENT));
  } catch (err) {
    console.warn('[SmartVocabulary] Falha ao persistir vocabulário:', err);
  }
}

export function clearVocabularyHistory(userId?: string): void {
  try {
    localStorage.removeItem(getVocabStorageKey(userId));
    window.dispatchEvent(new CustomEvent(VOCAB_UPDATED_EVENT));
  } catch (err) {
    console.warn('[SmartVocabulary] Falha ao limpar histórico do vocabulário:', err);
  }
}

export function removeVocabularyEntry(entryId: string, userId?: string): VocabularyEntry[] {
  const entries = loadVocabulary(userId).filter((e) => e.id !== entryId);
  saveVocabulary(entries, userId);
  return entries;
}

function computeRetentionScore(entry: VocabularyEntry, now: number): number {
  const ageDays = Math.max(0, (now - entry.lastUsedAt) / (1000 * 60 * 60 * 24));
  const freqWeight = Math.log2(entry.frequency + 1) * 100;
  const recencyWeight = Math.max(0, 100 - ageDays * 2);
  const phraseBonus = entry.type === 'phrase' ? 25 : 0;
  return freqWeight + recencyWeight + phraseBonus;
}

function upsertVocabularyItems(
  candidates: Array<{ text: string; type: 'word' | 'phrase' }>,
  userId?: string
): void {
  const config = getVocabularyConfig(userId);
  if (!config.enabled || candidates.length === 0) return;

  const entries = loadVocabulary(userId);
  const byId = new Map<string, VocabularyEntry>(entries.map((e) => [e.id, e]));
  const now = Date.now();
  let modified = false;

  // Deduplicate candidates within this single learning batch
  const seenBatch = new Set<string>();

  for (const item of candidates) {
    const clean = cleanDisplayToken(item.text);
    const id = normalizeVocabKey(clean);
    if (!id || seenBatch.has(id)) continue;
    seenBatch.add(id);

    if (item.type === 'word' && !isEligibleWord(clean)) continue;
    if (item.type === 'phrase' && !isEligiblePhrase(clean)) continue;

    const existing = byId.get(id);
    if (existing) {
      existing.frequency += 1;
      existing.lastUsedAt = now;
      // Prefer version with mixed/accented characters or most recent deliberate form
      if (clean.length >= existing.text.length) {
        existing.text = clean;
      }
      modified = true;
    } else {
      byId.set(id, {
        id,
        text: clean,
        type: item.type,
        frequency: 1,
        lastUsedAt: now,
        createdAt: now,
      });
      modified = true;
    }
  }

  if (!modified) return;

  let result = Array.from(byId.values());
  if (result.length > config.maxEntries) {
    result.sort((a, b) => computeRetentionScore(b, now) - computeRetentionScore(a, now));
    result = result.slice(0, config.maxEntries);
  }

  saveVocabulary(result, userId);
}

/**
 * Extracts and learns words and multi-word expressions from a committed text (Enter, blur, pause, submit).
 */
export function learnCommittedText(
  rawText: string,
  alreadyLearnedInBurst?: Set<string>,
  userId?: string
): void {
  const config = getVocabularyConfig(userId);
  if (!config.enabled || !rawText || !rawText.trim()) return;

  const candidates: Array<{ text: string; type: 'word' | 'phrase' }> = [];

  // Split by newlines or sentence separators first so phrases stay natural
  const segments = rawText
    .split(/[\r\n]+|[.;!?]+(?:\s+|$)/)
    .map((s) => cleanDisplayToken(s))
    .filter(Boolean);

  for (const segment of segments) {
    const rawWords = segment.split(/\s+/).filter(Boolean);

    // 1. Individual meaningful words
    for (const w of rawWords) {
      const cleanedWord = cleanDisplayToken(w);
      if (isEligibleWord(cleanedWord)) {
        candidates.push({ text: cleanedWord, type: 'word' });
      }
    }

    // 2. Full segment phrase (2 to 6 words)
    if (rawWords.length >= 2 && rawWords.length <= 6 && isEligiblePhrase(segment)) {
      candidates.push({ text: segment, type: 'phrase' });
    }

    // 3. Sliding 2-word and 3-word expressions for longer inputs
    if (rawWords.length >= 3) {
      for (let i = 0; i <= rawWords.length - 2; i++) {
        const bi = cleanDisplayToken(`${rawWords[i]} ${rawWords[i + 1]}`);
        if (isEligiblePhrase(bi)) {
          candidates.push({ text: bi, type: 'phrase' });
        }
        if (i <= rawWords.length - 3) {
          const tri = cleanDisplayToken(`${rawWords[i]} ${rawWords[i + 1]} ${rawWords[i + 2]}`);
          if (isEligiblePhrase(tri)) {
            candidates.push({ text: tri, type: 'phrase' });
          }
        }
      }
    }
  }

  const filteredCandidates = alreadyLearnedInBurst
    ? candidates.filter((c) => {
        const key = normalizeVocabKey(c.text);
        if (alreadyLearnedInBurst.has(key)) return false;
        alreadyLearnedInBurst.add(key);
        return true;
      })
    : candidates;

  upsertVocabularyItems(filteredCandidates, userId);
}

/**
 * Learns the just-completed word (and trailing 2-word phrase) when user hits a word boundary (space/punctuation).
 */
export function learnAtWordBoundary(
  textBeforeBoundary: string,
  alreadyLearnedInBurst?: Set<string>,
  userId?: string
): void {
  const config = getVocabularyConfig(userId);
  if (!config.enabled || !textBeforeBoundary) return;

  const trimmed = textBeforeBoundary.trim();
  if (!trimmed) return;

  const segments = trimmed.split(/[\r\n.;!?]+/);
  const lastSegment = cleanDisplayToken(segments[segments.length - 1] || '');
  if (!lastSegment) return;

  const words = lastSegment.split(/\s+/).filter(Boolean);
  if (words.length === 0) return;

  const candidates: Array<{ text: string; type: 'word' | 'phrase' }> = [];
  const lastWord = cleanDisplayToken(words[words.length - 1]);

  if (isEligibleWord(lastWord)) {
    candidates.push({ text: lastWord, type: 'word' });
  }

  if (words.length >= 2) {
    const lastTwo = cleanDisplayToken(`${words[words.length - 2]} ${lastWord}`);
    if (isEligiblePhrase(lastTwo)) {
      candidates.push({ text: lastTwo, type: 'phrase' });
    }
  }

  if (words.length >= 3 && words.length <= 5) {
    if (isEligiblePhrase(lastSegment)) {
      candidates.push({ text: lastSegment, type: 'phrase' });
    }
  }

  const filteredCandidates = alreadyLearnedInBurst
    ? candidates.filter((c) => {
        const key = normalizeVocabKey(c.text);
        if (alreadyLearnedInBurst.has(key)) return false;
        alreadyLearnedInBurst.add(key);
        return true;
      })
    : candidates;

  upsertVocabularyItems(filteredCandidates, userId);
}

/**
 * Records explicit selection of a suggestion (boosts frequency and refreshes lastUsedAt).
 */
export function recordSuggestionSelection(entryId: string, userId?: string): void {
  const config = getVocabularyConfig(userId);
  if (!config.enabled) return;

  const entries = loadVocabulary(userId);
  const target = entries.find((e) => e.id === entryId);
  if (!target) return;

  target.frequency += 1;
  target.lastUsedAt = Date.now();
  saveVocabulary(entries, userId);
}

/**
 * Computes real-time ranked suggestions for the current text field value and cursor position.
 */
export function getSuggestionsForInput(
  fullValue: string,
  cursorPos: number,
  limit = 6,
  userId?: string
): VocabularySuggestion[] {
  const config = getVocabularyConfig(userId);
  if (!config.enabled) return [];

  const safeCursor = Math.max(0, Math.min(cursorPos, fullValue.length));
  const beforeCursor = fullValue.slice(0, safeCursor);

  if (!beforeCursor || beforeCursor.trim().length < 2) {
    return [];
  }

  const endsWithSpace = /\s$/.test(beforeCursor);
  const trimmedBefore = beforeCursor.trim();
  const normFull = normalizeVocabKey(trimmedBefore);
  if (!normFull || normFull.length < 2) return [];

  // Extract segments after sentence breaks for contextual phrase completion
  const activeClause = trimmedBefore.split(/[\r\n.;!?]+/).pop()?.trim() || trimmedBefore;
  const clauseWords = activeClause.split(/\s+/).filter(Boolean);
  const normClause = normalizeVocabKey(activeClause);

  const currentWord = endsWithSpace ? '' : cleanDisplayToken(clauseWords[clauseWords.length - 1] || '');
  const normCurrentWord = normalizeVocabKey(currentWord);

  const tail2Words =
    !endsWithSpace && clauseWords.length >= 2
      ? `${clauseWords[clauseWords.length - 2]} ${currentWord}`
      : endsWithSpace && clauseWords.length >= 1
      ? `${clauseWords[clauseWords.length - 1]} `
      : '';
  const normTail2Words = normalizeVocabKey(tail2Words);

  // If the user is typing pure numbers alone (e.g. product code 0513), avoid distracting suggestions
  if (!endsWithSpace && clauseWords.length === 1 && /^\d+$/.test(currentWord)) {
    return [];
  }

  const entries = loadVocabulary(userId);
  if (entries.length === 0) return [];

  const now = Date.now();
  const candidates: VocabularySuggestion[] = [];
  const seenNormalized = new Set<string>();

  for (const entry of entries) {
    if (seenNormalized.has(entry.id)) continue;

    // Skip if already identically typed
    if (!endsWithSpace && (entry.id === normFull || entry.id === normClause)) {
      continue;
    }
    if (!endsWithSpace && clauseWords.length === 1 && entry.id === normCurrentWord) {
      continue;
    }

    let matchMode: VocabularySuggestion['matchMode'] | null = null;
    let baseRelevance = 0;

    if (endsWithSpace) {
      // User just finished a word and hit space: suggest learned phrases starting with the clause or last word!
      if (normClause.length >= 2 && entry.type === 'phrase' && entry.id.startsWith(`${normClause} `)) {
        matchMode = 'full_prefix';
        baseRelevance = 1250;
      } else if (
        normTail2Words.length >= 2 &&
        entry.type === 'phrase' &&
        entry.id.startsWith(`${normTail2Words} `)
      ) {
        matchMode = 'tail_prefix';
        baseRelevance = 950;
      }
    } else {
      if (normClause.length >= 2 && entry.id.startsWith(normClause)) {
        matchMode = 'full_prefix';
        baseRelevance = 1200 + (entry.type === 'phrase' ? 160 : 0);
      } else if (normTail2Words.length >= 4 && entry.id.startsWith(normTail2Words)) {
        matchMode = 'tail_prefix';
        baseRelevance = 920;
      } else if (normCurrentWord.length >= 2 && entry.id.startsWith(normCurrentWord)) {
        matchMode = 'word_prefix';
        baseRelevance = 680;
      } else if (normClause.length >= 3 && entry.id.includes(normClause)) {
        matchMode = 'substring';
        baseRelevance = 240;
      }
    }

    if (!matchMode) continue;

    // Frequency & Recency scoring
    const freqScore = Math.log2(entry.frequency + 1) * 140;
    const ageHours = Math.max(0, (now - entry.lastUsedAt) / (1000 * 60 * 60));
    let recencyScore = 0;
    if (ageHours <= 1) recencyScore = 220;
    else if (ageHours <= 24) recencyScore = 150;
    else if (ageHours <= 168) recencyScore = 90;
    else recencyScore = Math.max(0, 60 - ageHours / 24);

    // Slight preference for concise, directly actionable matches
    const score = baseRelevance + freqScore + recencyScore;
    seenNormalized.add(entry.id);
    candidates.push({ entry, matchMode, score });
  }

  candidates.sort((a, b) => b.score - a.score || b.entry.lastUsedAt - a.entry.lastUsedAt);
  return candidates.slice(0, limit);
}

/**
 * Applies a chosen suggestion cleanly at the current cursor position, preserving surrounding text.
 */
export function applySuggestionToValue(
  fullValue: string,
  cursorPos: number,
  suggestion: VocabularySuggestion
): { newValue: string; newCursorPos: number } {
  const safeCursor = Math.max(0, Math.min(cursorPos, fullValue.length));
  const beforeCursor = fullValue.slice(0, safeCursor);
  const afterCursor = fullValue.slice(safeCursor);

  let replaceStartIndex = 0;

  if (suggestion.matchMode === 'full_prefix' || suggestion.matchMode === 'substring') {
    // Replace active clause (after last newline or sentence separator, preserving leading spaces)
    const clauseBreakMatch = beforeCursor.match(/^([\s\S]*?(?:[\r\n]+|[.;!?]+\s+)|\s*)/);
    replaceStartIndex = clauseBreakMatch ? clauseBreakMatch[0].length : 0;
  } else if (suggestion.matchMode === 'tail_prefix') {
    const endsWithSpace = /\s$/.test(beforeCursor);
    if (endsWithSpace) {
      const m = beforeCursor.match(/(\S+\s+)$/);
      replaceStartIndex = m ? beforeCursor.length - m[1].length : 0;
    } else {
      const m = beforeCursor.match(/(\S+\s+\S+)$/);
      replaceStartIndex = m ? beforeCursor.length - m[1].length : 0;
    }
  } else {
    // 'word_prefix': replace just the current partial word
    const m = beforeCursor.match(/([^\s.,;:!?()[\]{}"'`]+)$/);
    replaceStartIndex = m ? beforeCursor.length - m[1].length : safeCursor;
  }

  const prefix = beforeCursor.slice(0, replaceStartIndex);
  const insertion = suggestion.entry.text;
  const needsSpaceAfter = afterCursor.length > 0 && !/^\s/.test(afterCursor);
  const newValue = `${prefix}${insertion}${needsSpaceAfter ? ' ' : ''}${afterCursor}`;
  const newCursorPos = prefix.length + insertion.length;

  return { newValue, newCursorPos };
}

/**
 * Returns top learned vocabulary entries sorted by frequency and recency (for viewing/managing in Settings).
 */
export function getTopVocabularyEntries(limit = 30, userId?: string): VocabularyEntry[] {
  const now = Date.now();
  const entries = loadVocabulary(userId);
  return [...entries]
    .sort((a, b) => computeRetentionScore(b, now) - computeRetentionScore(a, now))
    .slice(0, limit);
}
