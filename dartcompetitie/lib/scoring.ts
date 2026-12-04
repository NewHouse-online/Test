/** Puntentelling. Puur (geen database), zodat het ook in de browser gebruikt kan worden. */

export type Settings = {
  club_name: string;
  competition_name: string;
  matches_per_player: number;
  legs_to_win: number;
  result_points: Record<string, number>;
  short_leg_bonus: { max_darts: number; points: number }[];
  finish_bonus: { min: number; points: number }[];
  points_per_180: number;
  high_finish_min: number;
  use_writers: boolean;
  default_boards: number;
  refresh_seconds: number;
  public_show_today: boolean;
  tv_mode: 'wissel' | 'wedstrijden' | 'stand';
  tv_seconds: number;
  tv_results: number;
  admin_password_hash: string;
  admin_password_default: boolean;
};

export const DEFAULT_SETTINGS: Settings = {
  club_name: 'Dartvereniging',
  competition_name: 'Vrijdagcompetitie',
  matches_per_player: 4,
  legs_to_win: 2,
  result_points: { '2-0': 3, '2-1': 2, '1-2': 1, '0-2': 0 },
  short_leg_bonus: [{ max_darts: 20, points: 1 }],
  finish_bonus: [
    { min: 100, points: 1 }, { min: 110, points: 2 }, { min: 120, points: 3 }, { min: 130, points: 4 },
    { min: 140, points: 5 }, { min: 150, points: 6 }, { min: 160, points: 7 }, { min: 170, points: 8 },
  ],
  points_per_180: 0,
  high_finish_min: 100,
  use_writers: true,
  default_boards: 2,
  refresh_seconds: 30,
  public_show_today: true,
  tv_mode: 'wissel',
  tv_seconds: 20,
  tv_results: 8,
  admin_password_hash: '',
  admin_password_default: true,
};

export type ScoreConfig = Pick<Settings, 'legs_to_win' | 'result_points' | 'short_leg_bonus' | 'finish_bonus' | 'points_per_180'>;

export function legsToWin(s: ScoreConfig): number {
  return Math.max(1, Number(s.legs_to_win) || 2);
}

/** Alle mogelijke uitslagen (eigen perspectief) met punten. */
export function resultPointsTable(s: ScoreConfig): Record<string, number> {
  const w = legsToWin(s);
  const t: Record<string, number> = {};
  for (let l = 0; l < w; l++) { const k = `${w}-${l}`; t[k] = s.result_points[k] ?? (w + 1 - l); }
  for (let l = w - 1; l >= 0; l--) { const k = `${l}-${w}`; t[k] = s.result_points[k] ?? l; }
  return t;
}

/** Grens voor een snelle leg (maximaal X pijlen) en de bonus ervoor. */
export function shortLegRule(s: ScoreConfig): { max_darts: number; points: number } {
  return s.short_leg_bonus[0] ?? { max_darts: 20, points: 1 };
}

export function shortLegPoints(s: ScoreConfig, quick: boolean | null | undefined): number {
  return quick ? shortLegRule(s).points : 0;
}

export function finishPoints(s: ScoreConfig, finish: number | null | undefined): number {
  if (!finish) return 0;
  let best = 0;
  for (const r of s.finish_bonus) if (finish >= r.min) best = Math.max(best, r.points);
  return best;
}

export function validFinish(f: number): boolean {
  return f >= 2 && f <= 170 && ![159, 162, 163, 165, 166, 168, 169].includes(f);
}

export type Leg = { leg_no: number; winner: number; quick: boolean; finish: number | null };
export type PlayerPoints = { match: number; short: number; finish: number; s180: number; bonus: number; total: number };

export function matchPoints(
  s: ScoreConfig,
  m: { player1_id: number; player2_id: number; legs1: number; legs2: number; status: string; legs: Leg[]; s180: Record<number, number> },
): Record<number, PlayerPoints> {
  const out: Record<number, PlayerPoints> = {};
  const table = resultPointsTable(s);
  for (const [pid, own, opp] of [[m.player1_id, m.legs1, m.legs2], [m.player2_id, m.legs2, m.legs1]]) {
    let short = 0, fin = 0;
    for (const l of m.legs) {
      if (l.winner !== pid) continue;
      short += shortLegPoints(s, l.quick);
      fin += finishPoints(s, l.finish);
    }
    const b180 = (m.s180[pid] ?? 0) * (s.points_per_180 || 0);
    const res = m.status === 'gespeeld' ? table[`${own}-${opp}`] ?? 0 : 0;
    out[pid] = { match: res, short, finish: fin, s180: b180, bonus: short + fin + b180, total: res + short + fin + b180 };
  }
  return out;
}
