import Link from 'next/link';
import { requireAdmin } from '@/lib/auth';
import { loadAll, computeStandings } from '@/lib/data';
import { playersAction } from '@/lib/actions';
import { ConfirmButton } from '@/components/client';

export const metadata = { title: 'Spelers' };

const START: [string, string][] = [
  ['start_points', 'Punten'], ['start_played', 'Gespeeld'], ['start_won', 'Gewonnen'], ['start_lost', 'Verloren'],
  ['start_legs_for', 'Legs voor'], ['start_legs_against', 'Legs tegen'], ['start_180', "180's"], ['start_hf', 'Finishes 100+'],
];

export default async function SpelersPage() {
  await requireAdmin();
  const d = await loadAll();
  const st = new Map(computeStandings(d).map((s) => [s.id, s]));
  const players = [...d.players].sort((a, b) => Number(b.active) - Number(a.active) || a.name.localeCompare(b.name, 'nl'));
  return (
    <div className="grid grid-side-r">
      <section className="card">
        <h2>Spelers <small className="muted">{players.length}</small></h2>
        <p className="muted small">Startwaarden zijn de punten en statistieken van vóór dit systeem (bijvoorbeeld uit je Excel). Ze tellen mee in de stand.</p>
        {!players.length && <p>Nog geen spelers. Voeg ze rechts toe of <Link href="/admin/excel">importeer uit Excel</Link>.</p>}
        <div className="plist">
          {players.map((p) => {
            const s = st.get(p.id);
            return (
              <details key={p.id} className={`pitem${p.active ? '' : ' inactive'}`} id={`p${p.id}`}>
                <summary>
                  <strong>{p.name}</strong>
                  {!p.active && <span className="badge">inactief</span>}
                  <span className="muted small">{s ? `${s.total} pnt · ${s.played} gesp.` : ''}{p.start_points ? ` · start ${p.start_points}` : ''}</span>
                </summary>
                <form action={playersAction} className="form">
                  <input type="hidden" name="action" value="edit" /><input type="hidden" name="id" value={p.id} />
                  <div className="row2">
                    <label>Naam<input name="name" defaultValue={p.name} required /></label>
                    <label className="check"><input type="checkbox" name="active" defaultChecked={p.active} /> Actief (doet mee in loting)</label>
                  </div>
                  <div className="row4">
                    {START.map(([k, label]) => (
                      <label key={k}>{label}<input type="number" name={k} defaultValue={(p as unknown as Record<string, number>)[k]} /></label>
                    ))}
                  </div>
                  <div className="btns">
                    <button className="btn btn-primary">Opslaan</button>
                    <a className="btn" href={`/speler/${p.id}`} target="_blank" rel="noreferrer">Statistieken ↗</a>
                  </div>
                </form>
                <form action={playersAction} className="right">
                  <input type="hidden" name="action" value="delete" /><input type="hidden" name="id" value={p.id} />
                  <ConfirmButton message="Speler verwijderen?" className="btn btn-sm btn-danger">Verwijderen</ConfirmButton>
                </form>
              </details>
            );
          })}
        </div>
      </section>
      <section className="card">
        <h2>Spelers toevoegen</h2>
        <form action={playersAction} className="form">
          <input type="hidden" name="action" value="add" />
          <label>Eén naam per regel<textarea name="names" rows={8} placeholder={'Jan de Vries\nPiet Jansen'} /></label>
          <button className="btn btn-primary">Toevoegen</button>
        </form>
        <p className="muted small">Of importeer een complete lijst met tussenstand via <Link href="/admin/excel">Excel</Link>.</p>
      </section>
    </div>
  );
}
