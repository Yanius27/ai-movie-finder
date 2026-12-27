# AI Movie Finder 🎬

Семантический поиск фильмов на основе AI. Проект использует векторные эмбеддинги и pgvector для поиска фильмов по смыслу, а не по ключевым словам.

## Стек технологий

- **Next.js 16** — React-фреймворк
- **PostgreSQL + pgvector** — база данных с поддержкой векторного поиска
- **Drizzle ORM** — TypeSafe ORM для работы с БД
- **OpenRouter** — API для генерации эмбеддингов и chat-запросов (text-embedding-3-small)
- **TMDB API** — источник данных о фильмах
- **Tailwind CSS v4** — стилизация
- **pnpm** — менеджер пакетов

## Как запустить проект с нуля

### 1. Клонировать репозиторий

```bash
git clone https://github.com/<your-username>/ai-movie-finder.git
cd ai-movie-finder
```

### 2. Установить pnpm (если ещё не установлен)

```bash
npm install -g pnpm
```

### 3. Установить зависимости

```bash
pnpm install
```

### 4. Запустить PostgreSQL

Убедитесь, что у вас установлен [Docker](https://www.docker.com/).

```bash
docker compose up -d
```

Будет запущен контейнер с PostgreSQL 17 и расширением pgvector на порту `5434`.

### 5. Настроить переменные окружения

Скопируйте файл `.env` (или создайте его вручную):

```env
DATABASE_URL="postgres://admin:password123@127.0.0.1:5434/movie_finder"
OPENROUTER_API_KEY="sk-or-v1-..."
TMDB_API_KEY="..."
```

Где взять ключи:

- **OPENROUTER_API_KEY** — зарегистрируйтесь на [OpenRouter](https://openrouter.ai/) и создайте API-ключ
- **TMDB_API_KEY** — зарегистрируйтесь на [TMDB](https://www.themoviedb.org/) и получите API-ключ в настройках аккаунта

### 6. Сгенерировать и применить миграции

```bash
pnpm dlx drizzle-kit push
```

Эта команда создаст таблицу `movies` с поддержкой vector-поиска.

### 7. Наполнить базу фильмами

```bash
pnpm dlx tsx db/seed.ts
```

Скрипт:

1. Загружает популярные фильмы из TMDB (5 страниц)
2. Генерирует для них векторные эмбеддинги через OpenRouter
3. Сохраняет всё в PostgreSQL

### 8. Запустить dev-сервер

```bash
pnpm dev
```

Откройте [http://localhost:3000](http://localhost:3000) в браузере.

## Команды

| Команда                        | Описание                               |
| ------------------------------ | -------------------------------------- |
| `pnpm dev`                     | Запуск dev-сервера                     |
| `pnpm build`                   | Сборка для production                  |
| `pnpm start`                   | Запуск production-сборки               |
| `pnpm lint`                    | Проверка кода через ESLint             |
| `docker compose up -d`         | Запуск PostgreSQL                      |
| `pnpm dlx drizzle-kit push`    | Применить миграции БД                  |
| `pnpm dlx tsx db/seed.ts`      | Наполнить БД фильмами                  |
| `pnpm exec drizzle-kit studio` | Открыть визуальное отображение таблицы |

## Как это работает

1. Фильмы загружаются из TMDB и для каждого генерируется векторный эмбеддинг (1536-мерный) с помощью `text-embedding-3-small` через OpenRouter
2. Эмбеддинги сохраняются в PostgreSQL с расширением pgvector
3. Поиск происходит через косинусную близость между эмбеддингом запроса пользователя и эмбеддингами фильмов в базе
4. HNSW-индекс на колонке `embedding` обеспечивает быстрый поиск даже на больших объёмах данных
