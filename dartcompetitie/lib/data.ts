import 'server-only';
import { cache } from 'react';
import bcrypt from 'bcryptjs';
import { query } from './db';
import { DEFAULT_SETTINGS, Settings, Leg, PlayerPoints, matchPoints, shortLegRule } from './scoring';

/* ---------------- Instellingen ---------------- */

export const getSettings = cache(async (): Promise<Settings> => {
  const s: Settings = { ...DEFAULT_SETTINGS };
  const rows = await query<{ key: string; value: unknown }>('SELECT key, value FROM settings');
  for (const r of rows) (s as Record<string, unknown>)[r.key] = r.value;
  if (!s.admin_password_hash) {
    s.admin_password_hash = bcrypt.hashSync('darts', 10);
    s.admin_password_default = true;
    await saveSetting('admin_password_hash', s.admin_password_hash);
    await saveSetting('admin_password_default', true);
  }
  s.use_writers = Boolean(s.use_writers);
  s.public_show_today = Boolean(s.public_show_today);
  return s;
});

export async function saveSetting(key: keyof Settings, value: unknown): Promise<void> {
  await query('INSERT INTO settings(key, value) VALUES($1, $2::jsonb) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value', [key, JSON.stringify(value)]);
}

/* ---------------- Types ---------------- */

export type Player = {
  id: number; name: string; active: boolean;
  start_points: number; start_played: number; start_won: number; start_lost: number;
  start_legs_for: number; start_legs_against: number; start_180: number; start_hf: number;
};
export type Evening = { id: number; date: string; boards: number; matches_per_player: number; status: string };
export type Match = {
  id: number; evening_id: number; date: string; round: number; board: number;
  player1_id: number; player2_id: number; writer_id: number | null;
  legs1: number; legs2: number; status: 'gepland' | 'bezig' | 'gespeeld'; updated_at: string;
  legs: Leg[]; s180: Record<number, number>; points: Record<number, PlayerPoints>;
};
export type Stats = {
  id: number; name: string; active: boolean;
  played: number; won: number; lost: number; legs_for: number; legs_against: number; saldo: number;
  start_points: number; match_points: number; bonus: number; bonus_short: number; bonus_finish: number; bonus_180: number;
  n180: number; hf: number; short_legs: number; highest_finish: number | null;
  written: number; evenings: number; results: Record<string, number>; total: number; rank: number;
};

/* ---------------- Alles laden (per request gecachet) ---------------- */

export const loadAll = cache(async () => {
  const settings = await getSettings();
  const [players, evenings, matchRows, legRows, r180, ep] = await Promise.all([
    query<Player>('SELECT * FROM players ORDER BY lower(name)'),
    query<Evening>('SELECT id, date, boards, matches_per_player, status FROM evenings ORDER BY date DESC, id DESC'),
    query('SELECT m.*, e.date FROM matches m JOIN evenings e ON e.id = m.evening_id ORDER BY e.date, m.round, m.board, m.id'),
    query('SELECT * FROM legs ORDER BY match_id, leg_no'),
    query('SELECT * FROM match_180s'),
    query<{ evening_id: number; player_id: number }>('SELECT evening_id, player_id FROM evening_players'),
  ]);
  const playerMap = new Map<number, Player>(players.map((p) => [p.id, p]));
  const matches = new Map<number, Match>();
  for (const m of matchRows) {
    matches.set(m.id, {
      id: m.id, evening_id: m.evening_id, date: m.date, round: m.round, board: m.board,
      player1_id: m.player1_id, player2_id: m.player2_id, writer_id: m.writer_id ?? null,
      legs1: m.legs1, legs2: m.legs2, status: m.status, updated_at: m.updated_at ? new Date(m.updated_at).toISOString() : '',
      legs: [], s180: { [m.player1_id]: 0, [m.player2_id]: 0 }, points: {},
    });
  }
  const maxDarts = shortLegRule(settings).max_darts;
  for (const l of legRows) {
    // 'darts' is een oud veld; een snelle leg wordt nu met een vinkje vastgelegd
    const quick = Boolean(l.quick) || (l.darts !== null && l.darts !== undefined && l.darts <= maxDarts);
    matches.get(l.match_id)?.legs.push({ leg_no: l.leg_no, winner: l.winner_id, quick, finish: l.finish ?? null });
  }
  for (const r of r180) { const m = matches.get(r.match_id); if (m) m.s180[r.player_id] = r.count; }
  for (const m of matches.values()) m.points = matchPoints(settings, m);

  const eveningPlayers = new Map<number, number[]>();
  for (const r of ep) {
    if (!eveningPlayers.has(r.evening_id)) eveningPlayers.set(r.evening_id, []);
    eveningPlayers.get(r.evening_id)!.push(r.player_id);
  }
  for (const [k, list] of eveningPlayers) eveningPlayers.set(k, list.sort((a, b) => (playerMap.get(a)?.name ?? '').localeCompare(playerMap.get(b)?.name ?? '', 'nl')));

  const pname = (id: number | null | undefined) => (id ? playerMap.get(id)?.name ?? '?' : '—');
  return { settings, players, playerMap, evenings, matches: [...matches.values()], matchMap: matches, eveningPlayers, pname };
});

export type AllData = Awaited<ReturnType<typeof loadAll>>;

/* ---------------- Stand ---------------- */

export function computeStandings(d: AllData): Stats[] {
  const s = d.settings;
  const stats = new Map<number, Stats>();
  for (const p of d.players) {
    stats.set(p.id, {
      id: p.id, name: p.name, active: p.active,
      played: p.start_played, won: p.start_won, lost: p.start_lost,
      legs_for: p.start_legs_for, legs_against: p.start_legs_against, saldo: 0,
      start_points: p.start_points, match_points: 0, bonus: 0, bonus_short: 0, bonus_finish: 0, bonus_180: 0,
      n180: p.start_180, hf: p.start_hf, short_legs: 0, highest_finish: null,
      written: 0, evenings: 0, results: {}, total: p.start_points, rank: 0,
    });
  }
  const evs = new Map<number, Set<number>>();
  for (const m of d.matches) {
    if (m.writer_id && m.status === 'gespeeld') { const w = stats.get(m.writer_id); if (w) w.written++; }
    if (m.status !== 'gespeeld') continue;
    for (const [pid, own, opp] of [[m.player1_id, m.legs1, m.legs2], [m.player2_id, m.legs2, m.legs1]]) {
      const st = stats.get(pid);
      if (!st) continue;
      const pt = m.points[pid];
      st.played++;
      if (own > opp) st.won++; else st.lost++;
      st.legs_for += own; st.legs_against += opp;
      st.match_points += pt.match; st.bonus_short += pt.short; st.bonus_finish += pt.finish; st.bonus_180 += pt.s180;
      st.bonus += pt.bonus; st.total += pt.total;
      st.n180 += m.s180[pid] ?? 0;
      st.results[`${own}-${opp}`] = (st.results[`${own}-${opp}`] ?? 0) + 1;
      if (!evs.has(pid)) evs.set(pid, new Set());
      evs.get(pid)!.add(m.evening_id);
      for (const l of m.legs) {
        if (l.winner !== pid) continue;
        if (l.finish && l.finish >= s.high_finish_min) st.hf++;
        if (l.finish && (st.highest_finish === null || l.finish > st.highest_finish)) st.highest_finish = l.finish;
        if (l.quick) st.short_legs++;
      }
    }
  }
  const list = [...stats.values()]
    .map((st) => ({ ...st, evenings: evs.get(st.id)?.size ?? 0, saldo: st.legs_for - st.legs_against }))
    .filter((st) => st.active || st.played > 0 || st.total !== 0)
    .sort((a, b) => b.total - a.total || b.won - a.won || b.saldo - a.saldo || a.name.localeCompare(b.name, 'nl'));
  let rank = 0;
  list.forEach((st, i) => {
    const prev = list[i - 1];
    if (!prev || prev.total !== st.total || prev.won !== st.won || prev.saldo !== st.saldo) rank = i + 1;
    st.rank = rank;
  });
  return list;
}

export const getStandings = cache(async () => computeStandings(await loadAll()));

/* ---------------- Speeldag ---------------- */

export function eveningMatches(d: AllData, eveningId: number): Match[] {
  return d.matches.filter((m) => m.evening_id === eveningId);
}

export type DayRow = { id: number; played: number; won: number; legs_for: number; legs_against: number; points: number; bonus: number; todo: number; written: number };

export function eveningTable(d: AllData, eveningId: number): DayRow[] {
  const t = new Map<number, DayRow>();
  const get = (id: number) => {
    if (!t.has(id)) t.set(id, { id, played: 0, won: 0, legs_for: 0, legs_against: 0, points: 0, bonus: 0, todo: 0, written: 0 });
    return t.get(id)!;
  };
  for (const p of d.eveningPlayers.get(eveningId) ?? []) get(p);
  for (const m of eveningMatches(d, eveningId)) {
    if (m.writer_id) get(m.writer_id).written++;
    for (const [p, own, opp] of [[m.player1_id, m.legs1, m.legs2], [m.player2_id, m.legs2, m.legs1]]) {
      const r = get(p);
      if (m.status !== 'gespeeld') { r.todo++; continue; }
      r.played++;
      if (own > opp) r.won++;
      r.legs_for += own; r.legs_against += opp;
      r.points += m.points[p].total; r.bonus += m.points[p].bonus;
    }
  }
  return [...t.values()].sort((a, b) => b.points - a.points || b.won - a.won || (b.legs_for - b.legs_against) - (a.legs_for - a.legs_against));
}

/** Speeldag van vandaag, of de laatste nog open speeldag. */
export function currentEvening(d: AllData): Evening | null {
  const today = todayStr();
  return d.evenings.find((e) => e.date === today) ?? d.evenings.find((e) => e.status === 'open') ?? null;
}

export function todayStr(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Amsterdam', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
}
