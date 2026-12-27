import { cosineDistance, and, sql, type SQL } from "drizzle-orm";
import { db } from "@/db";
import { movies } from "@/db/schema";
import { generateText } from "ai";
import { chatModel } from "./ai";

const OPENROUTER_API_KEY = process.env.OPENROUTER_API_KEY;

// ── Types ──────────────────────────────────────────────────────────────

export type SearchResult = {
  id: number;
  tmdbId: number;
  title: string;
  overview: string;
  genres: string;
  posterPath: string | null;
  releaseDate: string | null;
  voteAverage: number | null;
};

export type SearchAnalysis = {
  reasoning: string;
  yearFrom: number | null;
  yearTo: number | null;
};

// ── Extract year from query via regex (no LLM) ────────────────────────

function extractYearRange(query: string) {
  const lower = query.toLowerCase();

  // "90 годы", "90-е", "1990е"
  const dMatch = lower.match(/(\d{2})\s*[-еы]*\s*(?:годы|год|г|е|ые|ых)/);
  if (dMatch) {
    const n = parseInt(dMatch[1]);
    if (n >= 0 && n <= 99) {
      const c = n < 100 ? 1900 + n : n;
      const start = Math.floor(c / 10) * 10;
      return { yearFrom: start, yearTo: start + 9 };
    }
  }

  // "1998 года", "1998г"
  const yMatch = query.match(/(\d{4})\s*(?:года|год|г\.?)/);
  if (yMatch) {
    const y = parseInt(yMatch[1]);
    if (y >= 1900 && y <= 2099) return { yearFrom: y, yearTo: y };
  }

  return { yearFrom: null, yearTo: null };
}

// ── Embedding ──────────────────────────────────────────────────────────

async function embed(query: string): Promise<number[]> {
  const response = await fetch("https://openrouter.ai/api/v1/embeddings", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${OPENROUTER_API_KEY}`,
      "Content-Type": "application/json",
      "HTTP-Referer": "http://localhost:3000",
      "X-Title": "AI Movie Finder",
    },
    body: JSON.stringify({
      model: "openai/text-embedding-3-small",
      input: [query],
      encoding_format: "float",
    }),
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(
      `OpenRouter embedding error (${response.status}): ${errorText}`,
    );
  }

  const data = (await response.json()) as {
    data: { embedding: number[] }[];
  };
  return data.data[0].embedding;
}

// ── Cyrillic-aware word check (JS \b doesn't work for Russian) ────────

/** Check if `word` appears as a separate word in `text` (handles Cyrillic) */
function hasWord(text: string, word: string): boolean {
  const esc = word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(
    `(?:^|[\\s,.;:!?«»\"'()\\[\\]{}])${esc}(?=[\\s,.;:!?«»\"'()\\[\\]{}]|$)`,
    "i",
  ).test(text);
}

/** Check if `stem` appears as a beginning of a word (for "ужас" → "ужасы", "ужасный") */
function hasStem(text: string, stem: string): boolean {
  const esc = stem.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(
    `(?:^|[\\s,.;:!?«»\"'()\\[\\]{}])${esc}[\\wа-яё]*?(?=[\\s,.;:!?«»\"'()\\[\\]{}]|$)`,
    "i",
  ).test(text);
}

// ── Extract genre filters from query keywords (no LLM) ────────────────

function extractGenreFilters(query: string) {
  const required: string[] = [];
  const excluded: string[] = [];

  // ── Required genres — user explicitly asks for a format ───────────
  if (hasWord(query, "мультфильм") || hasWord(query, "мультик")) {
    required.push("мультфильм");
  }
  if (hasWord(query, "аниме")) {
    required.push("мультфильм");
  }
  if (hasStem(query, "документальн")) {
    required.push("документальный");
  }
  if (hasStem(query, "ужас") || hasStem(query, "страшн")) {
    required.push("ужасы");
  }
  if (hasStem(query, "комеди") || hasStem(query, "смешн")) {
    required.push("комедия");
  }
  if (hasWord(query, "триллер")) {
    required.push("триллер");
  }
  if (
    hasStem(query, "драм") &&
    !hasWord(query, "мелодрам") &&
    !hasWord(query, "мелодрама")
  ) {
    required.push("драма");
  }
  if (hasWord(query, "детектив")) {
    required.push("детектив");
  }
  if (hasStem(query, "фантастик")) {
    required.push("фантастика");
  }
  if (hasWord(query, "фэнтези") || hasWord(query, "фентези")) {
    required.push("фэнтези");
  }
  if (hasStem(query, "приключен")) {
    required.push("приключения");
  }
  if (hasStem(query, "семейн")) {
    required.push("семейный");
  }
  if (hasWord(query, "криминал")) {
    required.push("криминал");
  }
  if (hasWord(query, "боевик")) {
    required.push("боевик");
  }
  if (hasWord(query, "мелодрама") || hasWord(query, "мелодрам")) {
    required.push("мелодрама");
  }

  // ── Excluded genres — mood/theme contradictions ───────────────────
  // "фильм" (отдельно, не в составе "мультфильм") → ищет live-action
  const wantsLiveAction =
    hasWord(query, "фильм") &&
    !hasWord(query, "мультфильм") &&
    !hasWord(query, "мультик") &&
    !hasWord(query, "аниме") &&
    !hasWord(query, "анимация");
  if (wantsLiveAction && !required.includes("мультфильм")) {
    excluded.push("мультфильм");
  }

  if (hasStem(query, "грустн") || hasStem(query, "печальн")) {
    if (!required.includes("мультфильм")) {
      excluded.push("мультфильм");
    }
  }
  if (
    hasStem(query, "добр") ||
    hasStem(query, "душевн") ||
    hasStem(query, "трогательн")
  ) {
    excluded.push("ужасы", "боевик", "триллер");
  }
  if (hasStem(query, "весёл")) {
    excluded.push("ужасы", "триллер");
  }

  return {
    requiredGenres: [...new Set(required)],
    excludedGenres: [...new Set(excluded)],
  };
}

// ── LLM reranking (generateText — faster than generateObject) ──────────

async function rerankWithLLM(
  query: string,
  candidates: SearchResult[],
  limit: number,
): Promise<{ ids: number[]; reasoning: string } | null> {
  if (candidates.length <= limit) {
    return {
      ids: candidates.map((m) => m.id),
      reasoning: "Мало кандидатов, возвращаем все.",
    };
  }

  const list = candidates
    .map(
      (m, i) =>
        `${i + 1}. [ID:${m.id}] "${m.title}" (${m.releaseDate?.slice(0, 4) ?? "N/A"}) — ${m.genres}`,
    )
    .join("\n");

  const { text } = await generateText({
    model: chatModel,
    system: `Ты — эксперт по фильмам. Из списка выбери до ${limit} фильмов, которые лучше всего подходят под запрос пользователя.

Правила:
- "добрый", "душевный", "трогательный" → не ужасы, не боевик, не триллер
- "о дружбе/верности" → именно об этом, а не о любви или семье
- "о животных" → фильмы про животных, а не супергероев или людей с "звериными" прозвищами
- "мультфильм" → только анимация
- "фильм" (без "мульт") → live-action, не анимация

Ответь ТОЛЬКО JSON: {"ids": [числа], "reasoning": "пояснение на русском"}. ids — ID выбранных фильмов. Если ничего не подходит — ids: [].`,
    prompt: `Запрос: "${query}"

Кандидаты:
${list}

Выбери подходящие фильмы и объясни почему.`,
  });

  // Parse JSON from response
  try {
    const jsonMatch = text.match(/\{[\s\S]*\}/);
    if (!jsonMatch) return null;
    const parsed = JSON.parse(jsonMatch[0]);
    return {
      ids: (parsed.ids ?? []).slice(0, limit),
      reasoning: parsed.reasoning ?? "",
    };
  } catch {
    return null;
  }
}

// ── Build all SQL filters ──────────────────────────────────────────────

function buildFilters(query: string) {
  const c: SQL[] = [];

  // Year
  const { yearFrom, yearTo } = extractYearRange(query);
  const yearExpr = sql`CAST(SUBSTRING(${movies.releaseDate} FROM 1 FOR 4) AS INTEGER)`;
  if (yearFrom != null) c.push(sql`${yearExpr} >= ${yearFrom}`);
  if (yearTo != null) c.push(sql`${yearExpr} <= ${yearTo}`);

  // Genres
  const { requiredGenres, excludedGenres } = extractGenreFilters(query);
  for (const g of requiredGenres) {
    c.push(sql`${movies.genres} ILIKE ${"%" + g + "%"}`);
  }
  for (const g of excludedGenres) {
    c.push(sql`${movies.genres} NOT ILIKE ${"%" + g + "%"}`);
  }

  return {
    where: c.length > 0 ? and(...c) : undefined,
    requiredGenres,
    excludedGenres,
    yearFrom,
    yearTo,
  };
}

// ── Main search ────────────────────────────────────────────────────────

export async function search(
  query: string,
  limit: number = 3,
): Promise<{
  results: SearchResult[];
  analysis: SearchAnalysis;
}> {
  // 1. Build all filters (year + genres) from keywords — instant, no LLM
  const { where, requiredGenres, excludedGenres, yearFrom, yearTo } =
    buildFilters(query);

  // 2. Embed original query
  const queryEmbedding = await embed(query);

  // 3. Vector similarity + filters
  const similarity = cosineDistance(movies.embedding, queryEmbedding);

  // 4. Fetch 6 candidates
  const candidates = await db
    .select({
      id: movies.id,
      tmdbId: movies.tmdbId,
      title: movies.title,
      overview: movies.overview,
      genres: movies.genres,
      posterPath: movies.posterPath,
      releaseDate: movies.releaseDate,
      voteAverage: movies.voteAverage,
    })
    .from(movies)
    .where(where)
    .orderBy(similarity)
    .limit(6);

  // 5. LLM reranking (generateText — faster)
  let results = candidates.slice(0, limit);
  let llmReasoning = "";

  try {
    const reranked = await rerankWithLLM(query, candidates, limit);
    if (reranked && reranked.ids.length > 0) {
      const idToMovie = new Map(candidates.map((m) => [m.id, m]));
      results = reranked.ids
        .map((id) => idToMovie.get(id))
        .filter(Boolean) as SearchResult[];
      llmReasoning = reranked.reasoning;
    }
  } catch {
    // LLM failed — use embedding results
  }

  // 6. Build reasoning for UI
  const parts: string[] = [];
  if (requiredGenres.length > 0)
    parts.push(`жанр: ${requiredGenres.join(", ")}`);
  if (excludedGenres.length > 0)
    parts.push(`без жанров: ${excludedGenres.join(", ")}`);
  if (yearFrom != null || yearTo != null) {
    parts.push(`${yearFrom ?? "..."}—${yearTo ?? "..."} года`);
  }
  const reasoning =
    llmReasoning ||
    (parts.length > 0
      ? `Ищем: ${parts.join("; ")}. Результаты по семантическому поиску.`
      : "Результаты по семантическому поиску.");

  return { results, analysis: { reasoning, yearFrom, yearTo } };
}
