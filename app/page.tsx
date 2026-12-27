import { Suspense } from "react";
import { io } from "next/cache";
import { search, type SearchResult, type SearchAnalysis } from "@/lib/search";
import { SearchForm } from "./search-form";

function Results({
  query,
  results,
  analysis,
}: {
  query: string;
  results: SearchResult[];
  analysis: SearchAnalysis | null;
}) {
  if (results.length === 0) {
    return (
      <div className="text-center py-16">
        <p className="text-lg text-zinc-500 dark:text-zinc-400">
          No movies found for &ldquo;{query}&rdquo;
        </p>
        <p className="text-sm text-zinc-400 dark:text-zinc-500 mt-2">
          Try a different description or search term
        </p>
      </div>
    );
  }

  return (
    <div>
      <p className="text-sm text-zinc-500 dark:text-zinc-400 mb-4">
        Found {results.length} result{results.length !== 1 ? "s" : ""} for
        &ldquo;{query}&rdquo;
      </p>

      {analysis && (
        <div className="mb-6 p-4 rounded-xl bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-900">
          <div className="flex items-start gap-3">
            <div className="w-6 h-6 mt-0.5 rounded-lg bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center shrink-0">
              <svg
                xmlns="http://www.w3.org/2000/svg"
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="white"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <circle cx="12" cy="12" r="10" />
                <path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3" />
                <path d="M12 17h.01" />
              </svg>
            </div>
            <div className="text-sm text-zinc-700 dark:text-zinc-300 space-y-1">
              <p>
                <span className="font-medium">Понимание запроса:</span>{" "}
                {analysis.reasoning}
              </p>
              {(analysis.yearFrom != null || analysis.yearTo != null) && (
                <p>
                  <span className="font-medium">Годы:</span>{" "}
                  {analysis.yearFrom ?? "..."} — {analysis.yearTo ?? "..."}
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      <div className="movie-grid">
        {results.map((movie) => (
          <MovieCard key={movie.id} movie={movie} />
        ))}
      </div>
    </div>
  );
}

function EmptyState() {
  return (
    <div className="flex flex-col items-center justify-center flex-1 py-16 px-4 text-center">
      <div className="w-16 h-16 mb-6 rounded-2xl bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center">
        <svg
          xmlns="http://www.w3.org/2000/svg"
          width="28"
          height="28"
          viewBox="0 0 24 24"
          fill="none"
          stroke="white"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <circle cx="11" cy="11" r="8" />
          <line x1="21" y1="21" x2="16.65" y2="16.65" />
        </svg>
      </div>
      <h2 className="text-xl font-semibold text-zinc-800 dark:text-zinc-200 mb-2">
        Find your next movie
      </h2>
      <p className="text-sm text-zinc-500 dark:text-zinc-400 max-w-md">
        Describe what you&apos;re in the mood for — a genre, a plot, or even a
        vibe — and let AI find the perfect match.
      </p>
    </div>
  );
}

function SearchFallback() {
  return (
    <div className="flex flex-col items-center justify-center flex-1 py-16">
      <div className="animate-pulse flex flex-col items-center gap-4">
        <div className="h-4 w-48 bg-zinc-200 dark:bg-zinc-800 rounded" />
        <div className="h-3 w-32 bg-zinc-200 dark:bg-zinc-800 rounded" />
      </div>
    </div>
  );
}

const TMDB_IMAGE_BASE = "https://image.tmdb.org/t/p/w342";

function MovieCard({ movie }: { movie: SearchResult }) {
  const year = movie.releaseDate
    ? new Date(movie.releaseDate).getFullYear()
    : null;
  const genres = movie.genres
    ? movie.genres.split(",").map((g) => g.trim())
    : [];

  return (
    <div className="movie-card">
      {movie.posterPath ? (
        <img
          src={`${TMDB_IMAGE_BASE}${movie.posterPath}`}
          alt={`${movie.title} poster`}
          className="movie-poster"
          loading="lazy"
        />
      ) : (
        <div className="movie-poster flex items-center justify-center text-zinc-400">
          <svg
            xmlns="http://www.w3.org/2000/svg"
            width="48"
            height="48"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <rect x="3" y="3" width="18" height="18" rx="2" ry="2" />
            <circle cx="8.5" cy="8.5" r="1.5" />
            <polyline points="21 15 16 10 5 21" />
          </svg>
        </div>
      )}
      <div className="flex flex-col gap-2 p-4">
        <div className="flex items-start justify-between gap-2">
          <h3 className="font-semibold text-base leading-tight text-zinc-900 dark:text-zinc-100 line-clamp-2">
            {movie.title}
          </h3>
          {movie.voteAverage != null && (
            <span className="rating-badge shrink-0">
              <svg
                xmlns="http://www.w3.org/2000/svg"
                width="12"
                height="12"
                viewBox="0 0 24 24"
                fill="currentColor"
              >
                <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
              </svg>
              {movie.voteAverage.toFixed(1)}
            </span>
          )}
        </div>

        {year && (
          <p className="text-xs text-zinc-500 dark:text-zinc-400">{year}</p>
        )}

        {genres.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {genres.map((genre) => (
              <span key={genre} className="genre-tag">
                {genre}
              </span>
            ))}
          </div>
        )}

        {movie.overview && (
          <p className="text-sm text-zinc-600 dark:text-zinc-400 line-clamp-3 leading-relaxed">
            {movie.overview}
          </p>
        )}
      </div>
    </div>
  );
}
export default function Home({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  return (
    <div className="flex flex-col flex-1 bg-zinc-50 dark:bg-black">
      <header className="sticky top-0 z-10 bg-white/80 dark:bg-black/80 backdrop-blur-md border-b border-zinc-200 dark:border-zinc-800">
        <div className="max-w-6xl mx-auto px-4 py-4">
          <div className="flex items-center gap-3 mb-3">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center shrink-0">
              <svg
                xmlns="http://www.w3.org/2000/svg"
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="white"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <polygon points="23 7 16 12 23 17 23 7" />
                <rect x="1" y="5" width="15" height="14" rx="2" ry="2" />
              </svg>
            </div>
            <h1 className="text-lg font-bold text-zinc-900 dark:text-zinc-100">
              AI Movie Finder
            </h1>
          </div>
          <Suspense fallback={null}>
            <SearchForm />
          </Suspense>
        </div>
      </header>

      <main className="flex-1 max-w-6xl mx-auto w-full px-4 py-8">
        <Suspense fallback={<SearchFallback />}>
          <SearchResults searchParams={searchParams} />
        </Suspense>
      </main>
    </div>
  );
}

async function SearchResults({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const { q } = await searchParams;
  const query = typeof q === "string" ? q.trim() : "";

  if (!query) {
    return <EmptyState />;
  }

  await io(); // Opt out of prerendering — search() uses Math.random() internally
  const { results, analysis } = await search(query);
  return <Results query={query} results={results} analysis={analysis} />;
}
