import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireAdmin } from '@/lib/auth';
import { loadAll, eveningMatches } from '@/lib/data';
import { eveningAction } from '@/lib/actions';
import { nlDate, shortDate } from '@/lib/format';
import { Schedule, EveningTable, StatusBadge } from '@/components/views';
import { ConfirmButton, PrintButton } from '@/components/client';
import { PlayerPicker } from '@/components/newday';

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  const d = await loadAll();
  const ev = d.evenings.find((e) => e.id === id);
  return { title: ev ? `Speeldag ${shortDate(ev.date)}` : 'Speeldag' };
}

export default async function SpeeldagPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const id = Number((await params).id);
  const d = await loadAll();
  const ev = d.evenings.find((e) => e.id === id);
  if (!ev) notFound();
  const present = d.eveningPlayers.get(id) ?? [];
  const matches = eveningMatches(d, id);
  const started = matches.some((m) => m.status !== 'gepland');
  const n = present.length;
  const useW = d.settings.use_writers;
  const maxBoards = Math.max(1, Math.floor(n / (useW ? 3 : 2)));
  const rounds = matches.length ? Math.max(...matches.map((m) => m.round)) - Math.min(...matches.map((m) => m.round)) + 1 : 0;
  const done = matches.filter((m) => m.status === 'gespeeld').length;
  const all = d.players.filter((p) => p.active).map((p) => ({ id: p.id, name: p.name }));
  const Hidden = ({ action }: { action: string }) => <><input type="hidden" name="id" value={id} /><input type="hidden" name="action" value={action} /></>;
  const options = all.map((p) => <option key={p.id} value={p.id}>{p.name}</option>);

  return (
    <>
      <p className="crumbs"><Link href="/admin">← Speeldagen</Link></p>
      <section className="card">
        <div className="card-head">
          <h1>{nlDate(ev.date)}</h1>
          <StatusBadge status={ev.status} />
        </div>
        <p className="muted">{n} spelers · {matches.length} wedstrijden ({done} gespeeld) · {rounds} rondes · {ev.matches_per_player} wedstrijden per speler</p>
        <p className="present">{present.map((p) => <span key={p} className="chip">{d.pname(p)}</span>).reduce<React.ReactNode[]>((a, c) => [...a, c, ' '], [])}</p>
        <div className="toolbar">
          <form action={eveningAction} className="inline">
            <Hidden action="boards" />
            <label>Borden <input type="number" name="boards" min={1} max={20} defaultValue={ev.boards} className="w-sm" /></label>
            <button className="btn">Planning aanpassen</button>
          </form>
          {ev.boards > maxBoards && <span className="muted small">Met {n} spelers{useW ? ' (incl. schrijvers)' : ''} kunnen er max. {maxBoards} borden tegelijk gebruikt worden.</span>}
          <PrintButton />
          {!started && (
            <form action={eveningAction} className="inline">
              <Hidden action="redraw" />
              <ConfirmButton message="Opnieuw loten? De huidige indeling verdwijnt." className="btn">🎲 Opnieuw loten</ConfirmButton>
            </form>
          )}
        </div>
      </section>

      <div className="grid grid-2 grid-wide">
        <section className="card">
          <h2>Schema <small className="muted">klik op een wedstrijd om de uitslag in te vullen</small></h2>
          <Schedule d={d} eveningId={id} admin />
        </section>
        <section className="card">
          <h2>Punten deze avond</h2>
          <EveningTable d={d} eveningId={id} links={false} />
        </section>
      </div>

      <div className="grid grid-2 noprint">
        {!started && (
          <details className="card">
            <summary><strong>Aanwezigen wijzigen &amp; opnieuw loten</strong></summary>
            <form action={eveningAction} className="form">
              <Hidden action="redraw" />
              <input type="hidden" name="with_players" value="1" />
              <label>Wedstrijden per speler <input type="number" name="matches_per_player" min={1} max={20} defaultValue={ev.matches_per_player} className="w-sm" /></label>
              <PlayerPicker players={all} checked={present} useWriters={useW} showInfo={false} />
              <button className="btn btn-primary">Opslaan &amp; opnieuw loten</button>
            </form>
          </details>
        )}
        <details className="card">
          <summary><strong>Extra wedstrijd toevoegen</strong></summary>
          <form action={eveningAction} className="form">
            <Hidden action="add_match" />
            <div className="row3">
              <label>Speler 1<select name="p1" required defaultValue=""><option value="">–</option>{options}</select></label>
              <label>Speler 2<select name="p2" required defaultValue=""><option value="">–</option>{options}</select></label>
              <label>Schrijver<select name="writer" defaultValue=""><option value="">–</option>{options}</select></label>
            </div>
            <button className="btn">Toevoegen</button>
          </form>
        </details>
        <details className="card">
          <summary><strong>Speeldag beheren</strong></summary>
          <form action={eveningAction} className="form inline">
            <Hidden action="date" />
            <label>Datum <input type="date" name="date" defaultValue={ev.date} /></label>
            <button className="btn">Wijzig datum</button>
          </form>
          <form action={eveningAction} className="form inline">
            {ev.status === 'open'
              ? <><Hidden action="close" /><button className="btn">✔ Speeldag afronden</button></>
              : <><Hidden action="reopen" /><button className="btn">Speeldag heropenen</button></>}
          </form>
          <form action={eveningAction} className="form inline">
            <Hidden action="delete" />
            <label>Typ VERWIJDER <input name="confirm" className="w-md" autoComplete="off" /></label>
            <button className="btn btn-danger">Speeldag verwijderen</button>
          </form>
        </details>
      </div>
    </>
  );
}
