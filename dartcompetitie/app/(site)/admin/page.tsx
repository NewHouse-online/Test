import Link from 'next/link';
import { requireAdmin } from '@/lib/auth';
import { loadAll, eveningMatches } from '@/lib/data';
import { createEvening } from '@/lib/actions';
import { nlDate } from '@/lib/format';
import { PlayerPicker } from '@/components/newday';
import { StatusBadge } from '@/components/views';

export const metadata = { title: 'Speeldagen' };

export default async function AdminHome() {
  await requireAdmin();
  const d = await loadAll();
  const s = d.settings;
  const players = d.players.filter((p) => p.active).map((p) => ({ id: p.id, name: p.name }));
  const last = d.evenings[0];
  const lastIds = last ? d.eveningPlayers.get(last.id) ?? [] : [];
  return (
    <>
      {s.admin_password_default && <div className="flash flash-warn">Je gebruikt nog het standaardwachtwoord. <Link href="/admin/instellingen#wachtwoord">Wijzig het hier.</Link></div>}
      <div className="grid grid-side-r">
        <section className="card">
          <h2>Nieuwe speeldag &amp; loting</h2>
          {players.length < 2 ? (
            <p>Voeg eerst spelers toe via <Link href="/admin/spelers">Spelers</Link> of <Link href="/admin/excel">importeer ze uit Excel</Link>.</p>
          ) : (
            <form action={createEvening} className="form">
              <PlayerPicker players={players} lastIds={lastIds} defaultBoards={s.default_boards} defaultK={s.matches_per_player} useWriters={s.use_writers} />
              <button className="btn btn-primary btn-lg">🎯 Loten!</button>
            </form>
          )}
        </section>
        <section className="card">
          <h2>Speeldagen</h2>
          {!d.evenings.length && <p className="muted">Nog geen speeldagen.</p>}
          <ul className="daylist">
            {d.evenings.map((e) => {
              const ms = eveningMatches(d, e.id);
              return (
                <li key={e.id}>
                  <Link href={`/admin/speeldag/${e.id}`}>{nlDate(e.date)}</Link>
                  <small className="muted">{d.eveningPlayers.get(e.id)?.length ?? 0} spelers · {ms.filter((m) => m.status === 'gespeeld').length}/{ms.length} gespeeld</small>
                  <StatusBadge status={e.status} />
                </li>
              );
            })}
          </ul>
        </section>
      </div>
    </>
  );
}
