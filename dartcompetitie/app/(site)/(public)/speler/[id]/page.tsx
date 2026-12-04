import Link from 'next/link';
import { notFound } from 'next/navigation';
import { loadAll, computeStandings, Match } from '@/lib/data';
import { shortDate, signed } from '@/lib/format';
import { PlayerLink } from '@/components/views';
import { CountUp } from '@/components/client';
import { shortLegRule } from '@/lib/scoring';

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const d = await loadAll();
  return { title: d.playerMap.get(Number((await params).id))?.name ?? 'Speler' };
}

export default async function SpelerPage({ params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  const d = await loadAll();
  if (!d.playerMap.has(id)) notFound();
  const s = computeStandings(d).find((x) => x.id === id);
  const p = d.playerMap.get(id)!;
  const hfMin = d.settings.high_finish_min;
  const maxDarts = shortLegRule(d.settings).max_darts;

  type Mine = { m: Match; opp: number; own: number; ag: number };
  const mine: Mine[] = [];
  const opp = new Map<number, { id: number; played: number; won: number; lost: number; lf: number; la: number }>();
  const finishes: { v: number; date: string; opp: number }[] = [];
  const fast: { date: string; opp: number }[] = [];
  for (const m of d.matches) {
    if ((m.player1_id !== id && m.player2_id !== id) || m.status !== 'gespeeld') continue;
    const isP1 = m.player1_id === id;
    const o = isP1 ? m.player2_id : m.player1_id;
    const own = isP1 ? m.legs1 : m.legs2;
    const ag = isP1 ? m.legs2 : m.legs1;
    mine.push({ m, opp: o, own, ag });
    if (!opp.has(o)) opp.set(o, { id: o, played: 0, won: 0, lost: 0, lf: 0, la: 0 });
    const r = opp.get(o)!;
    r.played++; if (own > ag) r.won++; else r.lost++; r.lf += own; r.la += ag;
    for (const l of m.legs) {
      if (l.winner !== id) continue;
      if (l.finish && l.finish >= hfMin) finishes.push({ v: l.finish, date: m.date, opp: o });
      if (l.quick) fast.push({ date: m.date, opp: o });
    }
  }
  finishes.sort((a, b) => b.v - a.v);
  fast.reverse();
  const recent = [...mine].reverse();
  const opps = [...opp.values()].sort((a, b) => b.played - a.played || b.won - a.won);
  const pick = (key: 'won' | 'lost') => {
    const max = Math.max(0, ...opps.map((o) => o[key]));
    return max ? { ids: opps.filter((o) => o[key] === max).map((o) => o.id), n: max } : null;
  };
  const most = pick('won');
  const least = pick('lost');

  const played = s?.played ?? p.start_played;
  const won = s?.won ?? p.start_won;
  const total = s?.total ?? p.start_points;
  const winPct = played ? Math.round((won / played) * 100) : 0;
  const avg = mine.length ? ((total - p.start_points) / mine.length).toFixed(2).replace('.', ',') : '–';
  const names = (r: { ids: number[] }) => r.ids.map((i, k) => <span key={i}>{k > 0 && ', '}<PlayerLink d={d} id={i} /></span>);
  const results = Object.entries(s?.results ?? {}).sort((a, b) => b[0].localeCompare(a[0]));

  return (
    <>
      <p className="crumbs"><Link href="/">← Stand</Link></p>
      <section className="card hero">
        <div className="hero-rank"><span>{s?.rank ?? '–'}</span><small>positie</small></div>
        <div className="hero-main">
          <h1>{p.name}</h1>
          <p className="muted">{played} wedstrijden · {won} gewonnen · {s?.lost ?? p.start_lost} verloren · {winPct}% winst</p>
        </div>
        <div className="hero-total"><span><CountUp value={total} /></span><small>punten</small></div>
      </section>

      <div className="kpis">
        <div className="kpi"><span>{s?.legs_for ?? 0}-{s?.legs_against ?? 0}</span><small>Legs (saldo {signed(s?.saldo ?? 0)})</small></div>
        <div className="kpi"><span>{s?.bonus ?? 0}</span><small>Bonuspunten</small></div>
        <div className="kpi"><span>{s?.n180 ?? 0}</span><small>Keer 180</small></div>
        <div className="kpi"><span>{s?.hf ?? 0}</span><small>Finishes {hfMin}+</small></div>
        <div className="kpi"><span>{s?.highest_finish ?? '–'}</span><small>Hoogste finish</small></div>
        <div className="kpi"><span>{s?.short_legs ?? 0}</span><small>Snelle legs (≤ {maxDarts} pijlen)</small></div>
        <div className="kpi"><span>{winPct}%</span><small>Winstpercentage</small></div>
        <div className="kpi"><span>{avg}</span><small>Gem. punten/wedstrijd</small></div>
      </div>

      <div className="grid grid-2">
        <section className="card">
          <h2>Laatste wedstrijden</h2>
          {!recent.length ? <p className="muted">Nog geen wedstrijden gespeeld in dit systeem.</p> : (
            <table className="tbl compact">
              <thead><tr><th>Datum</th><th>Tegenstander</th><th className="n">Uitslag</th><th className="n">Punten</th></tr></thead>
              <tbody>
                {recent.slice(0, 15).map((r) => {
                  const pt = r.m.points[id];
                  return (
                    <tr key={r.m.id}>
                      <td>{shortDate(r.m.date)}</td>
                      <td><PlayerLink d={d} id={r.opp} /></td>
                      <td className="n"><span className={`res ${r.own > r.ag ? 'res-w' : 'res-l'}`}>{r.own}-{r.ag}</span></td>
                      <td className="n"><strong>{pt.total}</strong>{pt.bonus > 0 && <small className="muted"> (+{pt.bonus} bonus)</small>}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </section>

        <section className="card">
          <h2>Tegenstanders</h2>
          <div className="duo">
            <div className="duo-item good"><small>Wint het vaakst van</small><strong>{most ? names(most) : '–'}</strong>{most && <small>{most.n}× gewonnen</small>}</div>
            <div className="duo-item bad"><small>Verliest het vaakst van</small><strong>{least ? names(least) : '–'}</strong>{least && <small>{least.n}× verloren</small>}</div>
          </div>
          {opps.length > 0 && (
            <table className="tbl compact">
              <thead><tr><th>Tegenstander</th><th className="n">Gesp.</th><th className="n">W</th><th className="n">V</th><th className="n">Legs</th></tr></thead>
              <tbody>
                {opps.map((o) => (
                  <tr key={o.id}><td><PlayerLink d={d} id={o.id} /></td><td className="n">{o.played}</td><td className="n">{o.won}</td><td className="n">{o.lost}</td><td className="n">{o.lf}-{o.la}</td></tr>
                ))}
              </tbody>
            </table>
          )}
        </section>

        <section className="card">
          <h2>Hoge finishes ({hfMin}+)</h2>
          {!finishes.length ? <p className="muted">Nog geen hoge finishes geregistreerd.</p> : (
            <ul className="chips">
              {finishes.map((f, i) => <li key={i}><strong>{f.v}</strong> <small>{shortDate(f.date)} tegen {d.pname(f.opp)}</small></li>)}
            </ul>
          )}
        </section>

        <section className="card">
          <h2>Snelle legs (≤ {maxDarts} pijlen)</h2>
          {!fast.length ? <p className="muted">Nog geen snelle legs geregistreerd.</p> : (
            <ul className="chips">
              {fast.slice(0, 12).map((f, i) => <li key={i}><strong>⚡</strong> <small>{shortDate(f.date)} tegen {d.pname(f.opp)}</small></li>)}
            </ul>
          )}
          <h3 className="mt">Puntenopbouw</h3>
          <table className="tbl compact">
            <tbody>
              {p.start_points !== 0 && <tr><td>Startpunten (geïmporteerd)</td><td className="n">{p.start_points}</td></tr>}
              <tr><td>Wedstrijdpunten</td><td className="n">{s?.match_points ?? 0}</td></tr>
              <tr><td>Bonus snelle legs</td><td className="n">{s?.bonus_short ?? 0}</td></tr>
              <tr><td>Bonus finishes</td><td className="n">{s?.bonus_finish ?? 0}</td></tr>
              {(s?.bonus_180 ?? 0) > 0 && <tr><td>Bonus 180&apos;s</td><td className="n">{s?.bonus_180}</td></tr>}
              <tr className="sum"><td>Totaal</td><td className="n">{total}</td></tr>
            </tbody>
          </table>
          <p className="muted small">Uitslagen: {results.length ? results.map(([k, v]) => `${k}: ${v}×`).join(' · ') : '–'} · {s?.written ?? 0}× geschreven</p>
        </section>
      </div>
    </>
  );
}
