import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireAdmin } from '@/lib/auth';
import { loadAll } from '@/lib/data';
import { nlDate } from '@/lib/format';
import { legsToWin } from '@/lib/scoring';
import { StatusBadge } from '@/components/views';
import { ResultForm } from './form';

export const metadata = { title: 'Uitslag invoeren' };

export default async function WedstrijdPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const id = Number((await params).id);
  const d = await loadAll();
  const m = d.matchMap.get(id);
  if (!m) notFound();
  const ev = d.evenings.find((e) => e.id === m.evening_id)!;
  const s = d.settings;
  const present = (d.eveningPlayers.get(m.evening_id) ?? []).filter((p) => p !== m.player1_id && p !== m.player2_id);
  const W = legsToWin(s);
  return (
    <>
      <p className="crumbs"><Link href={`/admin/speeldag/${ev.id}`}>← {nlDate(ev.date)}</Link></p>
      <section className="card result-card">
        <div className="card-head">
          <h1>{d.pname(m.player1_id)} <span className="muted">vs</span> {d.pname(m.player2_id)}</h1>
          <StatusBadge status={m.status} />
        </div>
        <p className="muted">Ronde {m.round} · Bord {m.board} · Schrijver: {d.pname(m.writer_id)} · Best of {2 * W - 1} legs</p>
        <ResultForm
          match={{ id: m.id, p1: m.player1_id, p2: m.player2_id, n1: d.pname(m.player1_id), n2: d.pname(m.player2_id), status: m.status,
            round: m.round, board: m.board, writer: m.writer_id, legs: m.legs, s180: m.s180 }}
          writers={present.map((p) => ({ id: p, name: d.pname(p) }))}
          score={{ legs_to_win: s.legs_to_win, result_points: s.result_points, short_leg_bonus: s.short_leg_bonus, finish_bonus: s.finish_bonus, points_per_180: s.points_per_180 }}
        />
      </section>
    </>
  );
}
