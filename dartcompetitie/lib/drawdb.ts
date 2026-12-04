import 'server-only';
import { query, one, valuesList } from './db';
import { getSettings } from './data';
import { drawPairings, scheduleMatches, pairKey } from './draw';

async function presentPlayers(eveningId: number): Promise<number[]> {
  return (await query<{ player_id: number }>('SELECT player_id FROM evening_players WHERE evening_id = $1', [eveningId])).map((r) => r.player_id);
}

/** Volledige loting voor een speeldag (verwijdert bestaande wedstrijden). */
export async function drawEvening(eveningId: number): Promise<void> {
  const ev = await one('SELECT * FROM evenings WHERE id = $1', [eveningId]);
  if (!ev) throw new Error('Speeldag niet gevonden.');
  const players = await presentPlayers(eveningId);
  if (players.length < 2) throw new Error('Er zijn minimaal 2 spelers nodig.');
  const history: Record<string, number> = {};
  for (const m of await query('SELECT player1_id, player2_id FROM matches WHERE evening_id <> $1', [eveningId])) {
    const k = pairKey(m.player1_id, m.player2_id);
    history[k] = (history[k] ?? 0) + 1;
  }
  const s = await getSettings();
  const pairs = drawPairings(players, ev.matches_per_player, history);
  const plan = scheduleMatches(pairs.map(([p1, p2]) => ({ p1, p2 })), players, ev.boards, s.use_writers);
  await query('DELETE FROM matches WHERE evening_id = $1', [eveningId]);
  if (plan.length) {
    const v = valuesList(plan.map((m) => [eveningId, m.round, m.board, m.p1, m.p2, m.writer]));
    await query(`INSERT INTO matches(evening_id, round, board, player1_id, player2_id, writer_id) VALUES ${v.sql}`, v.params);
  }
}

/** Herplant de nog niet begonnen wedstrijden (bv. na wijzigen aantal borden). */
export async function rescheduleEvening(eveningId: number): Promise<void> {
  const ev = await one('SELECT * FROM evenings WHERE id = $1', [eveningId]);
  if (!ev) return;
  const players = await presentPlayers(eveningId);
  const rows = await query('SELECT * FROM matches WHERE evening_id = $1', [eveningId]);
  const open: { id: number; p1: number; p2: number }[] = [];
  let maxRound = 0;
  const writeCounts: Record<number, number> = {};
  for (const r of rows) {
    if (r.status === 'gepland') open.push({ id: r.id, p1: r.player1_id, p2: r.player2_id });
    else {
      maxRound = Math.max(maxRound, r.round);
      if (r.writer_id) writeCounts[r.writer_id] = (writeCounts[r.writer_id] ?? 0) + 1;
    }
  }
  if (!open.length) return;
  for (const m of open) for (const p of [m.p1, m.p2]) if (!players.includes(p)) players.push(p);
  const s = await getSettings();
  const plan = scheduleMatches(open, players, ev.boards, s.use_writers, maxRound + 1, writeCounts);
  const v = valuesList(plan.map((m) => [m.id, m.round, m.board, m.writer]));
  await query(
    `UPDATE matches AS m SET round = v.round::int, board = v.board::int, writer_id = v.writer::int
     FROM (VALUES ${v.sql}) AS v(id, round, board, writer) WHERE m.id = v.id::int`,
    v.params,
  );
}
