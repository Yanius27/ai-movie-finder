import {
  pgTable,
  serial,
  integer,
  text,
  real,
  vector,
  index,
} from "drizzle-orm/pg-core";

export const movies = pgTable(
  "movies",
  {
    id: serial("id").primaryKey(),
    tmdbId: integer("tmdb_id").notNull().unique(),
    title: text("title").notNull(),
    overview: text("overview").notNull(),
    genres: text("genres").notNull(),
    posterPath: text("poster_path"),
    releaseDate: text("release_date"),
    voteAverage: real("vote_average"),
    embedding: vector("embedding", { dimensions: 1536 }),
  },
  (table) => [
    index("embedding_idx").using(
      "hnsw",
      table.embedding.op("vector_cosine_ops"),
    ),
  ],
);

export type Movie = typeof movies.$inferSelect;
export type NewMovie = typeof movies.$inferInsert;
