import { loadAll, computeStandings, currentEvening, eveningMatches, eveningTable, todayStr, Match } from '@/lib/data';
import { nlDate } from '@/lib/format';
import { TvShow, TvCard, TvData } from './show';

export const metadata = { title: 'TV' };

export default async function TvPage({ searchParams }: { searchParams: Promise<{ scherm?: string }> }) {
  const d = await loadAll();
  const s = d.settings;
  const sp = await searchParams;
  const mode = (['wissel', 'wedstrijden', 'stand'].includes(sp.scherm ?? '') ? sp.scherm : s.tv_mode) as TvData['mode'];
  const ev = currentEvening(d);
  const matches = ev ? eveningMatches(d, ev.id) : [];

  const card = (m: Match): TvCard => ({
    id: m.id, round: m.round, board: m.board, status: m.status, writer: m.writer_id ? d.pname(m.writer_id) : null,
    players: [[m.player1_id, m.legs1, m.legs2], [m.player2_id, m.legs2, m.legs1]].map(([p, own, opp]) => ({
      name: d.pname(p), legs: own, win: m.status === 'gespeeld' && own > opp, pts: m.status === 'gespeeld' ? m.points[p].total : null,
    })),
  });

  const live = matches.filter((m) => m.status === 'bezig').sort((a, b) => a.board - b.board || a.round - b.round);
  let planned = matches.filter((m) => m.status === 'gepland').sort((a, b) => a.round - b.round || a.board - b.board);
  const done = matches.filter((m) => m.status === 'gespeeld').sort((a, b) => b.updated_at.localeCompare(a.updated_at) || b.id - a.id);
  let now = live;
  let nowTitle = 'Nu bezig';
  if (!now.length && planned.length) {
    const r = planned[0].round;
    now = planned.filter((m) => m.round === r);
    planned = planned.filter((m) => m.round !== r);
    nowTitle = 'Nu aan de beurt';
  }
  const today = ev ? new Map(eveningTable(d, ev.id).map((r) => [r.id, r])) : new Map();
  const standings = computeStandings(d).map((x) => ({
    id: x.id, rank: x.rank, name: x.name, played: x.played, won: x.won, lost: x.lost, saldo: x.saldo, bonus: x.bonus, total: x.total,
    today: today.has(x.id) ? today.get(x.id)!.points : null,
  }));

  const data: TvData = {
    mode, seconds: Math.max(5, s.tv_seconds),
    club: s.club_name, competition: s.competition_name, dateLabel: nlDate(todayStr()),
    hasDay: !!ev && matches.length > 0, isToday: ev?.date === todayStr(),
    nowTitle, now: now.map(card), next: planned.map(card), done: done.slice(0, s.tv_results).map(card),
    nDone: done.length, nTotal: matches.length, standings,
  };
  return <TvShow data={data} />;
}
