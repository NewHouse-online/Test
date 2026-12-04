import 'server-only';

/**
 * Database-laag. Productie (Vercel): Neon Postgres via DATABASE_URL.
 * Lokaal zonder DATABASE_URL: ingebouwde Postgres (PGlite) in ./.data
 */

export type Row = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
type QueryFn = (text: string, params?: unknown[]) => Promise<Row[]>;

const g = globalThis as unknown as { __dcQuery?: Promise<QueryFn> };

async function init(): Promise<QueryFn> {
  const url = process.env.DATABASE_URL || process.env.POSTGRES_URL;
  let q: QueryFn;
  if (url) {
    const { neon } = await import('@neondatabase/serverless');
    const sql = neon(url);
    q = (text, params = []) => sql.query(text, params) as Promise<Row[]>;
  } else {
    const { PGlite } = await import('@electric-sql/pglite');
    const { mkdirSync } = await import('fs');
    mkdirSync('./.data', { recursive: true });
    const db = new PGlite('./.data/pglite');
    q = async (text, params = []) => (await db.query<Row>(text, params)).rows;
  }
  for (const stmt of SCHEMA) await q(stmt);
  return q;
}

export async function query<T extends Row = Row>(text: string, params: unknown[] = []): Promise<T[]> {
  if (!g.__dcQuery) g.__dcQuery = init().catch((e) => { g.__dcQuery = undefined; throw e; });
  const q = await g.__dcQuery;
  return (await q(text, params)) as T[];
}

export async function one<T extends Row = Row>(text: string, params: unknown[] = []): Promise<T | null> {
  const r = await query<T>(text, params);
  return r[0] ?? null;
}

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value JSONB)`,
  `CREATE TABLE IF NOT EXISTS players (
    id SERIAL PRIMARY KEY,
    name TEXT NOT NULL,
    active BOOLEAN NOT NULL DEFAULT TRUE,
    start_points INT NOT NULL DEFAULT 0,
    start_played INT NOT NULL DEFAULT 0,
    start_won INT NOT NULL DEFAULT 0,
    start_lost INT NOT NULL DEFAULT 0,
    start_legs_for INT NOT NULL DEFAULT 0,
    start_legs_against INT NOT NULL DEFAULT 0,
    start_180 INT NOT NULL DEFAULT 0,
    start_hf INT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ DEFAULT now()
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS players_name_uq ON players (lower(name))`,
  `CREATE TABLE IF NOT EXISTS evenings (
    id SERIAL PRIMARY KEY,
    date TEXT NOT NULL,
    boards INT NOT NULL DEFAULT 2,
    matches_per_player INT NOT NULL DEFAULT 4,
    status TEXT NOT NULL DEFAULT 'open',
    created_at TIMESTAMPTZ DEFAULT now()
  )`,
  `CREATE TABLE IF NOT EXISTS evening_players (
    evening_id INT NOT NULL REFERENCES evenings(id) ON DELETE CASCADE,
    player_id INT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
    PRIMARY KEY (evening_id, player_id)
  )`,
  `CREATE TABLE IF NOT EXISTS matches (
    id SERIAL PRIMARY KEY,
    evening_id INT NOT NULL REFERENCES evenings(id) ON DELETE CASCADE,
    round INT NOT NULL DEFAULT 1,
    board INT NOT NULL DEFAULT 1,
    player1_id INT NOT NULL REFERENCES players(id),
    player2_id INT NOT NULL REFERENCES players(id),
    writer_id INT REFERENCES players(id) ON DELETE SET NULL,
    legs1 INT NOT NULL DEFAULT 0,
    legs2 INT NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'gepland',
    updated_at TIMESTAMPTZ DEFAULT now()
  )`,
  `CREATE INDEX IF NOT EXISTS matches_evening_idx ON matches(evening_id)`,
  `CREATE TABLE IF NOT EXISTS legs (
    id SERIAL PRIMARY KEY,
    match_id INT NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
    leg_no INT NOT NULL,
    winner_id INT NOT NULL REFERENCES players(id),
    darts INT,
    finish INT
  )`,
  `ALTER TABLE legs ADD COLUMN IF NOT EXISTS quick BOOLEAN NOT NULL DEFAULT FALSE`,
  `CREATE INDEX IF NOT EXISTS legs_match_idx ON legs(match_id)`,
  `CREATE TABLE IF NOT EXISTS match_180s (
    match_id INT NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
    player_id INT NOT NULL REFERENCES players(id),
    count INT NOT NULL DEFAULT 0,
    PRIMARY KEY (match_id, player_id)
  )`,
];

/** Bouwt "($1,$2,$3),($4,$5,$6)" voor een multi-row insert. */
export function valuesList(rows: unknown[][]): { sql: string; params: unknown[] } {
  const params: unknown[] = [];
  const parts = rows.map((r) => '(' + r.map((v) => { params.push(v); return '$' + params.length; }).join(',') + ')');
  return { sql: parts.join(','), params };
}
