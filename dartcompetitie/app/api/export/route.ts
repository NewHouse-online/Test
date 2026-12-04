import { NextResponse } from 'next/server';
import { isAdmin } from '@/lib/auth';
import { loadAll, computeStandings, todayStr } from '@/lib/data';
import { shortLegPoints, finishPoints, shortLegRule } from '@/lib/scoring';
import { shortDate } from '@/lib/format';
import { buildWorkbook, IMPORT_LABELS } from '@/lib/excel';

export const dynamic = 'force-dynamic';

export async function GET() {
  if (!(await isAdmin())) return new NextResponse('Niet ingelogd', { status: 401 });
  const d = await loadAll();
  const s = d.settings;
  const st = computeStandings(d);
  const stand: (string | number | null)[][] = [['Positie', 'Naam', 'Gespeeld', 'Gewonnen', 'Verloren', 'Legs voor', 'Legs tegen', 'Saldo', 'Startpunten', 'Wedstrijdpunten',
    'Bonus snelle legs', 'Bonus finishes', 'Bonus 180', 'Totaal bonus', "180's", `Finishes ${s.high_finish_min}+`, 'Hoogste finish', 'Snelle legs', 'Speeldagen', 'Totaal punten']];
  for (const x of st) stand.push([x.rank, x.name, x.played, x.won, x.lost, x.legs_for, x.legs_against, x.saldo, x.start_points, x.match_points,
    x.bonus_short, x.bonus_finish, x.bonus_180, x.bonus, x.n180, x.hf, x.highest_finish, x.short_legs, x.evenings, x.total]);
  const wed: (string | number | null)[][] = [['Datum', 'Ronde', 'Bord', 'Speler 1', 'Speler 2', 'Schrijver', 'Legs 1', 'Legs 2', 'Status', 'Punten 1', 'Bonus 1', 'Punten 2', 'Bonus 2', '180 speler 1', '180 speler 2']];
  const legs: (string | number | null)[][] = [['Datum', 'Speler 1', 'Speler 2', 'Leg', 'Winnaar', `Snelle leg (max ${shortLegRule(s).max_darts} pijlen)`, 'Finish', 'Bonus snelle leg', 'Bonus finish']];
  for (const m of d.matches) {
    const a = m.player1_id, b = m.player2_id;
    wed.push([shortDate(m.date), m.round, m.board, d.pname(a), d.pname(b), m.writer_id ? d.pname(m.writer_id) : '', m.legs1, m.legs2, m.status,
      m.points[a].total, m.points[a].bonus, m.points[b].total, m.points[b].bonus, m.s180[a] ?? 0, m.s180[b] ?? 0]);
    for (const l of m.legs) legs.push([shortDate(m.date), d.pname(a), d.pname(b), l.leg_no, d.pname(l.winner), l.quick ? 'ja' : '', l.finish, shortLegPoints(s, l.quick), finishPoints(s, l.finish)]);
  }
  const imp: (string | number | null)[][] = [Object.values(IMPORT_LABELS)];
  for (const x of st) imp.push([x.name, x.total, x.played, x.won, x.lost, x.legs_for, x.legs_against, x.n180, x.hf]);
  const buf = await buildWorkbook({ Stand: stand, Wedstrijden: wed, Legs: legs, 'Spelers (import)': imp });
  return new NextResponse(new Uint8Array(buf), {
    headers: {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="stand-${todayStr()}.xlsx"`,
    },
  });
}
