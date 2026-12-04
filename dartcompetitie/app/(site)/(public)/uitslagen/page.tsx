import Link from 'next/link';
import { loadAll, eveningMatches } from '@/lib/data';
import { nlDate } from '@/lib/format';
import { Schedule, EveningTable } from '@/components/views';

export const metadata = { title: 'Uitslagen' };

export default async function UitslagenPage({ searchParams }: { searchParams: Promise<{ id?: string }> }) {
  const d = await loadAll();
  const sp = await searchParams;
  const evenings = d.evenings
    .map((e) => { const ms = eveningMatches(d, e.id); return { ...e, n: ms.length, done: ms.filter((m) => m.status === 'gespeeld').length }; })
    .filter((e) => e.n > 0);
  const id = Number(sp.id) || evenings[0]?.id || 0;
  const current = evenings.find((e) => e.id === id);
  return (
    <>
      <div className="pagehead"><h1>Uitslagen</h1><p>Alle speeldagen van de {d.settings.competition_name}</p></div>
      <div className="grid grid-side">
        <aside className="card">
          <h2>Speeldagen</h2>
          {!evenings.length && <p className="muted">Nog geen speeldagen.</p>}
          <ul className="daylist">
            {evenings.map((e) => (
              <li key={e.id} className={e.id === id ? 'on' : ''}>
                <Link href={`/uitslagen?id=${e.id}`}>{nlDate(e.date)}</Link>
                <small className="muted">{e.done}/{e.n} gespeeld</small>
              </li>
            ))}
          </ul>
        </aside>
        {current && (
          <section className="card">
            <h2>{nlDate(current.date)}</h2>
            <Schedule d={d} eveningId={current.id} />
            <h3 className="mt">Punten deze avond</h3>
            <EveningTable d={d} eveningId={current.id} />
          </section>
        )}
      </div>
    </>
  );
}
