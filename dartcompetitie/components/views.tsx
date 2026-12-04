import Link from 'next/link';
import { AllData, Match, Stats, eveningMatches, eveningTable } from '@/lib/data';
import { signed } from '@/lib/format';
import { CountUp } from './client';

export function StatusBadge({ status }: { status: string }) {
  const labels: Record<string, string> = { gepland: 'Gepland', bezig: 'Bezig', gespeeld: 'Gespeeld', open: 'open', afgerond: 'afgerond' };
  const cls = status === 'open' ? 'bezig' : status === 'afgerond' ? 'gespeeld' : status;
  return <span className={`badge badge-${cls}`}>{labels[status] ?? status}</span>;
}

export function PlayerLink({ d, id }: { d: AllData; id: number }) {
  return <Link href={`/speler/${id}`}>{d.pname(id)}</Link>;
}

function scoreText(m: Match) {
  return m.status === 'gepland' ? 'vs' : `${m.legs1} - ${m.legs2}`;
}

/** Schema per ronde. admin = klikbaar naar uitslag invoeren. */
export function Schedule({ d, eveningId, admin = false }: { d: AllData; eveningId: number; admin?: boolean }) {
  const matches = eveningMatches(d, eveningId);
  if (!matches.length) return <p className="muted">Nog geen wedstrijden geloot.</p>;
  const rounds = new Map<number, Match[]>();
  for (const m of matches) { if (!rounds.has(m.round)) rounds.set(m.round, []); rounds.get(m.round)!.push(m); }
  const name = (id: number) => (admin ? d.pname(id) : <PlayerLink d={d} id={id} />);
  return (
    <div className="rounds">
      {[...rounds.entries()].sort((a, b) => a[0] - b[0]).map(([r, list]) => {
        list.sort((a, b) => a.board - b.board);
        const done = list.filter((m) => m.status === 'gespeeld').length;
        const live = list.filter((m) => m.status === 'bezig').length;
        const cls = done === list.length ? 'round-done' : live || done ? 'round-live' : '';
        return (
          <section key={r} className={`round ${cls}`}>
            <h3>Ronde {r} <small>{done}/{list.length}</small></h3>
            {list.map((m) => {
              const w1 = m.status === 'gespeeld' && m.legs1 > m.legs2;
              const w2 = m.status === 'gespeeld' && m.legs2 > m.legs1;
              const inner = (
                <>
                  <span className="board">Bord {m.board}</span>
                  <span className={`p p1${w1 ? ' win' : ''}`}>{name(m.player1_id)}{m.status === 'gespeeld' && <> <em className="pts">+{m.points[m.player1_id].total}</em></>}</span>
                  <span className="score">{scoreText(m)}</span>
                  <span className={`p p2${w2 ? ' win' : ''}`}>{name(m.player2_id)}{m.status === 'gespeeld' && <> <em className="pts">+{m.points[m.player2_id].total}</em></>}</span>
                  <span className="writer">✎ {d.pname(m.writer_id)}</span>
                  {m.status === 'bezig' && <span className="livedot">live</span>}
                </>
              );
              return admin
                ? <Link key={m.id} href={`/admin/wedstrijd/${m.id}`} className={`match match-${m.status}`}>{inner}</Link>
                : <div key={m.id} className={`match match-${m.status}`}>{inner}</div>;
            })}
          </section>
        );
      })}
    </div>
  );
}

export function EveningTable({ d, eveningId, links = true }: { d: AllData; eveningId: number; links?: boolean }) {
  const rows = eveningTable(d, eveningId);
  return (
    <table className="tbl compact">
      <thead><tr><th>Speler</th><th className="n">Gesp.</th><th className="n">Gew.</th><th className="n">Legs</th><th className="n">Bonus</th><th className="n">Punten</th><th className="n hide-sm">Schrijft</th></tr></thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.id}>
            <td>{links ? <PlayerLink d={d} id={r.id} /> : d.pname(r.id)}{r.todo > 0 && <small className="muted"> ({r.todo} te gaan)</small>}</td>
            <td className="n">{r.played}</td><td className="n">{r.won}</td><td className="n">{r.legs_for}-{r.legs_against}</td>
            <td className="n">{r.bonus}</td><td className="n"><strong>{r.points}</strong></td><td className="n hide-sm">{r.written}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function StandingsTable({ rows, hfMin }: { rows: Stats[]; hfMin: number }) {
  if (!rows.length) return <p className="muted">Nog geen spelers.</p>;
  return (
    <div className="tbl-wrap">
      <table className="tbl standings anim-rows">
        <thead><tr>
          <th className="n">#</th><th>Speler</th><th className="n">Gesp.</th><th className="n">W</th><th className="n">V</th>
          <th className="n hide-sm">Legs</th><th className="n hide-sm">Saldo</th><th className="n hide-sm">Bonus</th>
          <th className="n hide-sm" title="Aantal 180's">180</th><th className="n hide-sm" title={`Finishes vanaf ${hfMin}`}>{hfMin}+</th>
          <th className="n">Punten</th>
        </tr></thead>
        <tbody>
          {rows.map((s) => (
            <tr key={s.id} className={s.rank <= 3 ? `top${s.rank}` : ''} style={{ animationDelay: `${Math.min(1.2, s.rank * 0.04)}s` }}>
              <td className="n rank">{s.rank}</td>
              <td className="name"><Link href={`/speler/${s.id}`}>{s.name}</Link></td>
              <td className="n">{s.played}</td><td className="n">{s.won}</td><td className="n">{s.lost}</td>
              <td className="n hide-sm">{s.legs_for}-{s.legs_against}</td><td className="n hide-sm">{signed(s.saldo)}</td>
              <td className="n hide-sm">{s.bonus}</td><td className="n hide-sm">{s.n180}</td><td className="n hide-sm">{s.hf}</td>
              <td className="n total">{s.total}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function Podium({ rows }: { rows: Stats[] }) {
  const top = rows.slice(0, 3);
  if (top.length < 3 || top[0].total === 0) return null;
  return (
    <div className="podium">
      {[1, 0, 2].map((i) => {
        const s = top[i];
        return (
          <Link key={s.id} className={`pod pod-${i + 1}`} href={`/speler/${s.id}`}>
            <span className="pod-medal">{s.rank}</span>
            <span className="pod-name">{s.name}</span>
            <span className="pod-pts"><CountUp value={s.total} /><small>pnt</small></span>
          </Link>
        );
      })}
    </div>
  );
}
