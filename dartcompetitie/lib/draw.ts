/**
 * Loting: koppelingen (wie tegen wie) en planning (ronde, bord, schrijver). Puur, zonder database.
 */

export const pairKey = (a: number, b: number) => `${Math.min(a, b)}-${Math.max(a, b)}`;
const rnd = Math.random;

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

/**
 * Iedere speler (bij voorkeur) k wedstrijden, geen dubbele tegenstanders op één avond,
 * zo min mogelijk herhaling over het seizoen (history).
 */
export function drawPairings(players: number[], k: number, history: Record<string, number> = {}): [number, number][] {
  const n = players.length;
  if (n < 2) return [];
  let best: [number, number][] = [];
  let bestCost = Infinity;
  for (let attempt = 0; attempt < 600; attempt++) {
    const rem = new Map<number, number>(players.map((p) => [p, k]));
    if ((n * k) % 2 === 1) { const p = players[Math.floor(rnd() * n)]; rem.set(p, rem.get(p)! - 1); }
    const cnt: Record<string, number> = {};
    const pairs: [number, number][] = [];
    let stuck = 0;
    for (;;) {
      const open = players.filter((p) => rem.get(p)! > 0);
      if (!open.length) break;
      const keyed = open.map((p) => [rem.get(p)!, rnd(), p] as const).sort((x, y) => y[0] - x[0] || y[1] - x[1]);
      const a = keyed[0][2];
      const opts = open.filter((b) => b !== a);
      if (!opts.length) { stuck += rem.get(a)!; rem.set(a, 0); continue; }
      const scored = opts.map((b) => {
        const key = pairKey(a, b);
        return [(cnt[key] ?? 0) * 1000 + (history[key] ?? 0) * 3 - rem.get(b)! * 2 + rnd() * 2.5, b] as const;
      }).sort((x, y) => x[0] - y[0]);
      const b = scored[0][1];
      const key = pairKey(a, b);
      cnt[key] = (cnt[key] ?? 0) + 1;
      rem.set(a, rem.get(a)! - 1); rem.set(b, rem.get(b)! - 1);
      pairs.push(rnd() < 0.5 ? [a, b] : [b, a]);
    }
    let cost = stuck * 10000;
    for (const [key, c] of Object.entries(cnt)) cost += (c - 1) * 1000 + (history[key] ?? 0) * c;
    if (cost < bestCost) { bestCost = cost; best = pairs; }
  }
  return best;
}

export type PlanIn = { id?: number; p1: number; p2: number };
export type PlanOut = PlanIn & { round: number; board: number; writer: number | null };

/** Verdeelt wedstrijden over rondes en borden en loot schrijvers. */
export function scheduleMatches(matches: PlanIn[], players: number[], boards: number, useWriters: boolean, startRound = 1, writeCounts: Record<number, number> = {}): PlanOut[] {
  const n = players.length;
  const canWrite = useWriters && n >= 3;
  const eb = Math.max(1, Math.min(boards, Math.floor(n / (useWriters ? 3 : 2)) || 1));
  let best: PlanOut[] = [];
  let bestCost = Infinity;

  for (let attempt = 0; attempt < 250; attempt++) {
    let remaining = shuffle(matches);
    const left = new Map<number, number>(players.map((p) => [p, 0]));
    for (const m of remaining) { left.set(m.p1, (left.get(m.p1) ?? 0) + 1); left.set(m.p2, (left.get(m.p2) ?? 0) + 1); }
    const writes = new Map<number, number>(players.map((p) => [p, writeCounts[p] ?? 0]));
    const lastPlay = new Map<number, number>(players.map((p) => [p, -99]));
    const lastWrite = new Map<number, number>(players.map((p) => [p, -99]));
    const out: PlanOut[] = [];
    let round = startRound;
    let consecutive = 0;

    while (remaining.length) {
      const scored = remaining.map((m, i) => {
        const rest = Math.min(round - (lastPlay.get(m.p1) ?? -99), round - (lastPlay.get(m.p2) ?? -99));
        return [-((left.get(m.p1) ?? 0) + (left.get(m.p2) ?? 0)) * 2 - Math.min(rest, 3) * 3 + rnd() * 2, i] as const;
      }).sort((x, y) => x[0] - y[0]);
      const busy = new Set<number>();
      const chosen: number[] = [];
      for (const [, i] of scored) {
        if (chosen.length >= eb) break;
        const m = remaining[i];
        if (busy.has(m.p1) || busy.has(m.p2) || m.p1 === m.p2) continue;
        if (canWrite && (chosen.length + 1) * 3 > n) break;
        chosen.push(i);
        busy.add(m.p1); busy.add(m.p2);
      }
      let board = 1;
      for (const i of chosen) {
        const m = remaining[i];
        let writer: number | null = null;
        if (canWrite) {
          const cands = players.filter((p) => !busy.has(p))
            .map((p) => [(writes.get(p) ?? 0) * 10 + (lastWrite.get(p) === round - 1 ? 4 : 0) + rnd() * 3, p] as const)
            .sort((x, y) => x[0] - y[0]);
          if (cands.length) {
            writer = cands[0][1];
            busy.add(writer);
            writes.set(writer, (writes.get(writer) ?? 0) + 1);
            lastWrite.set(writer, round);
          }
        }
        for (const p of [m.p1, m.p2]) {
          if (lastPlay.get(p) === round - 1) consecutive++;
          lastPlay.set(p, round);
          left.set(p, (left.get(p) ?? 0) - 1);
        }
        out.push({ ...m, round, board: board++, writer });
      }
      remaining = remaining.filter((_, i) => !chosen.includes(i));
      round++;
      if (round > startRound + 500) break;
    }
    const rounds = round - startRound;
    const wv = canWrite ? [...writes.values()] : [0];
    const cost = rounds * 1000 + (Math.max(...wv) - Math.min(...wv)) * 30 + consecutive * 4;
    if (cost < bestCost) { bestCost = cost; best = out; }
  }
  return best;
}
