import "dotenv/config";
import { db } from "./index";
import { movies, NewMovie } from "./schema";

const TMDB_API_KEY = process.env.TMDB_API_KEY;
const OPENROUTER_API_KEY = process.env.OPENROUTER_API_KEY;
const PAGES_TO_FETCH = 5;

interface TMDBMovie {
  id: number;
  title: string;
  overview: string;
  genre_ids: number[];
  poster_path: string | null;
  release_date: string;
  vote_average: number;
}

interface EmbeddingResponse {
  data: { embedding: number[] }[];
}

async function fetchGenres(): Promise<Map<number, string>> {
  const res = await fetch(
    `https://api.themoviedb.org/3/genre/movie/list?api_key=${TMDB_API_KEY}&language=ru-RU`,
  );

  if (!res.ok) throw new Error(`Ошибка загрузки жанров TMDB: ${res.status}`);

  const data = await res.json();
  const map = new Map<number, string>();

  for (const g of data.genres) {
    map.set(g.id, g.name);
  }

  return map;
}

async function fetchPopularMovies(page: number): Promise<TMDBMovie[]> {
  const res = await fetch(
    `https://api.themoviedb.org/3/movie/popular?api_key=${TMDB_API_KEY}&language=ru-RU&page=${page}`,
  );

  if (!res.ok)
    throw new Error(`Ошибка загрузки страницы ${page}: ${res.status}`);

  const data = await res.json();
  return data.results;
}

async function generateEmbedding(text: string): Promise<number[]> {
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
      input: [text],
      encoding_format: "float",
    }),
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(
      `OpenRouter embedding error (${response.status}): ${errorText}`,
    );
  }

  const data = (await response.json()) as EmbeddingResponse;
  return data.data[0].embedding;
}

async function seed() {
  if (!TMDB_API_KEY || !OPENROUTER_API_KEY) {
    throw new Error("Проверь наличие TMDB_API_KEY и OPENROUTER_API_KEY в .env");
  }

  console.log("1. Загружаем справочник жанров из TMDB...");

  const genresMap = await fetchGenres();

  console.log(`2. Загружаем фильмы (${PAGES_TO_FETCH} страниц)...`);

  const rawMovies: TMDBMovie[] = [];
  for (let page = 1; page <= PAGES_TO_FETCH; page++) {
    const pageMovies = await fetchPopularMovies(page);
    rawMovies.push(...pageMovies);
  }

  const uniqueMoviesMap = new Map<number, TMDBMovie>();
  for (const m of rawMovies) {
    if (m.overview && m.overview.trim().length > 20) {
      uniqueMoviesMap.set(m.id, m);
    }
  }

  const validMovies = Array.from(uniqueMoviesMap.values());
  console.log(`Отобрано уникальных фильмов с описанием: ${validMovies.length}`);

  const textToEmbed = validMovies.map((m) => {
    const moviesGenres = m.genre_ids
      .map((id) => genresMap.get(id))
      .filter(Boolean)
      .join(", ");

    return `Название: ${m.title}. Дата выпуска: ${m.release_date}. Жанры: ${moviesGenres}. Сюжет: ${m.overview}`;
  });

  console.log("3. Генерируем векторные эмбеддинги через OpenRouter...");

  const embeddings: number[][] = [];
  for (let i = 0; i < textToEmbed.length; i += 20) {
    const batch = textToEmbed.slice(i, i + 20);
    const batchResults = await Promise.all(
      batch.map((text) => generateEmbedding(text)),
    );
    embeddings.push(...batchResults);
    console.log(
      `   ...обработано ${Math.min(i + 20, textToEmbed.length)} из ${textToEmbed.length}`,
    );
  }

  console.log("4. Удаляем старые данные и сохраняем новые...");

  await db.delete(movies);

  const recordsToInsert: NewMovie[] = validMovies.map((m, index) => ({
    tmdbId: m.id,
    title: m.title,
    overview: m.overview,
    genres: m.genre_ids
      .map((id) => genresMap.get(id))
      .filter(Boolean)
      .join(", "),
    posterPath: m.poster_path,
    releaseDate: m.release_date || null,
    voteAverage: m.vote_average || null,
    embedding: embeddings[index],
  }));

  await db
    .insert(movies)
    .values(recordsToInsert)
    .onConflictDoNothing({ target: movies.tmdbId });

  console.log("✅ Готово! База успешно наполнена фильмами.");
  process.exit(0);
}

seed().catch((err) => {
  console.error("❌ Ошибка при выполнении seed:", err);
  process.exit(1);
});
