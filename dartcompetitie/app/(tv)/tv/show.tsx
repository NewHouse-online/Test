'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';

export type TvCard = {
  id: number; round: number; board: number; status: string; writer: string | null;
  players: { name: string; legs: number; win: boolean; pts: number | null }[];
};
export type TvStanding = { id: number; rank: number; name: string; played: number; won: number; lost: number; saldo: number; bonus: number; total: number; today: number | null };
export type TvData = {
  mode: 'wissel' | 'wedstrijden' | 'stand'; seconds: number;
  club: string; competition: string; dateLabel: string;
  hasDay: boolean; isToday: boolean;
  nowTitle: string; now: TvCard[]; next: TvCard[]; done: TvCard[]; nDone: number; nTotal: number;
  standings: TvStanding[];
};
type SlideName = 'wedstrijden' | 'stand';

function Card({ m, kind }: { m: TvCard; kind: 'live' | 'now' | 'next' | 'done' }) {
  return (
    <div className={`tm tm-${kind}`}>
      <div className="tm-board">{kind === 'done' ? `R${m.round}` : <><small>Bord</small>{m.board}</>}</div>
      <div className="tm-rows">
        {m.players.map((p, i) => (
          <div key={i} className={`tm-row${p.win ? ' win' : ''}`}>
            <span className="tm-name">{p.name}</span>
            {p.pts !== null && <em>+{p.pts}</em>}
            <b>{m.status === 'gepland' ? '' : p.legs}</b>
          </div>
        ))}
      </div>
      {kind !== 'done' && m.writer && <div className="tm-writer">✎ {m.writer}</div>}
    </div>
  );
}

function Matches({ d }: { d: TvData }) {
  if (!d.hasDay) {
    return <div className="tv-empty"><div className="tv-empty-mark" /><h2>Vandaag geen speeldag</h2><p>Tot vrijdag!</p></div>;
  }
  let lastRound: number | null = null;
  const nextShown = d.next.slice(0, 5);
  return (
    <>
      <div className="tv-cols">
        <div className="tv-col tv-col-now">
          <h2><span className="dot" />{d.nowTitle}</h2>
          {!d.now.length && <p className="tv-muted">Alle wedstrijden zijn gespeeld. 🎯</p>}
          {d.now.map((m) => <Card key={m.id} m={m} kind={m.status === 'bezig' ? 'live' : 'now'} />)}
        </div>
        <div className="tv-col">
          <h2>Straks</h2>
          {!d.next.length && <p className="tv-muted">Geen wedstrijden meer gepland.</p>}
          {nextShown.map((m) => {
            const head = m.round !== lastRound ? <h3>Ronde {m.round}</h3> : null;
            lastRound = m.round;
            return <div key={m.id} style={{ display: 'contents' }}>{head}<Card m={m} kind="next" /></div>;
          })}
          {d.next.length > nextShown.length && <p className="tv-muted">+ {d.next.length - nextShown.length} meer…</p>}
        </div>
        <div className="tv-col">
          <h2>Gespeeld <small>{d.nDone} / {d.nTotal}</small></h2>
          {!d.done.length && <p className="tv-muted">Nog geen uitslagen.</p>}
          {d.done.map((m) => <Card key={m.id} m={m} kind="done" />)}
        </div>
      </div>
      <div className="tv-progress"><span style={{ width: `${d.nTotal ? Math.round((d.nDone / d.nTotal) * 100) : 0}%` }} /></div>
    </>
  );
}

function Standings({ d }: { d: TvData }) {
  const n = d.standings.length;
  if (!n) return <div className="tv-empty"><h2>Nog geen stand</h2></div>;
  const cols = n <= 10 ? 1 : n <= 26 ? 2 : 3;
  const per = Math.ceil(n / cols);
  const chunks = Array.from({ length: cols }, (_, i) => d.standings.slice(i * per, (i + 1) * per));
  return (
    <div className={`tv-stand cols-${cols}${per > 10 ? ' dense' : ''}`}>
      {chunks.map((rows, ci) => (
        <table key={ci} className="tv-tbl">
          <thead><tr>
            <th className="n">#</th><th>Speler</th><th className="n">Gesp</th><th className="n">W</th><th className="n">V</th><th className="n">Saldo</th><th className="n">Bonus</th>
            {d.hasDay && <th className="n">Vandaag</th>}<th className="n">Punten</th>
          </tr></thead>
          <tbody>
            {rows.map((s) => (
              <tr key={s.id} className={s.rank <= 3 ? `top top${s.rank}` : ''} style={{ animationDelay: `${(0.05 * s.rank).toFixed(2)}s` }}>
                <td className="n rank">{s.rank}</td><td className="name">{s.name}</td>
                <td className="n">{s.played}</td><td className="n">{s.won}</td><td className="n">{s.lost}</td>
                <td className="n">{s.saldo > 0 ? '+' : ''}{s.saldo}</td><td className="n">{s.bonus}</td>
                {d.hasDay && <td className="n today">{s.today === null ? '' : s.today > 0 ? `+${s.today}` : s.today}</td>}
                <td className="n total">{s.total}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ))}
    </div>
  );
}

export function TvShow({ data: d }: { data: TvData }) {
  const router = useRouter();
  const slides: SlideName[] = d.mode === 'stand' ? ['stand'] : d.mode === 'wedstrijden' ? ['wedstrijden'] : d.hasDay ? ['wedstrijden', 'stand'] : ['stand'];
  const [current, setCurrent] = useState<SlideName>(slides[0]);
  const [cycle, setCycle] = useState(0); // telt wissels, voor de timer-animatie
  const [clock, setClock] = useState('');
  const [hint, setHint] = useState(true);
  const [idle, setIdle] = useState(true);
  const shownAt = useRef(Date.now());
  const active = slides.includes(current) ? current : slides[0];

  // data verversen elke 10 s
  useEffect(() => {
    const t = setInterval(() => router.refresh(), 10_000);
    const reload = setTimeout(() => location.reload(), 6 * 3600_000);
    return () => { clearInterval(t); clearTimeout(reload); };
  }, [router]);

  // schermen wisselen
  useEffect(() => {
    const t = setInterval(() => {
      if (slides.length > 1 && Date.now() - shownAt.current >= d.seconds * 1000) {
        shownAt.current = Date.now();
        setCurrent((c) => slides[(slides.indexOf(c) + 1) % slides.length]);
        setCycle((c) => c + 1);
      }
    }, 500);
    return () => clearInterval(t);
  }, [slides.join(','), d.seconds]); // eslint-disable-line react-hooks/exhaustive-deps

  // klok, hint en cursor
  useEffect(() => {
    const tick = () => setClock(new Intl.DateTimeFormat('nl-NL', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Amsterdam' }).format(new Date()));
    tick();
    const t = setInterval(tick, 1000);
    const h = setTimeout(() => setHint(false), 6000);
    let idleT: ReturnType<typeof setTimeout>;
    const move = () => { setIdle(false); clearTimeout(idleT); idleT = setTimeout(() => setIdle(true), 3000); };
    document.addEventListener('mousemove', move);
    return () => { clearInterval(t); clearTimeout(h); clearTimeout(idleT); document.removeEventListener('mousemove', move); };
  }, []);

  useEffect(() => { document.body.classList.toggle('nocursor', idle); }, [idle]);

  const titles: Record<SlideName, string> = { wedstrijden: d.isToday ? 'Wedstrijden vandaag' : 'Wedstrijden', stand: `Stand ${d.competition}` };
  const fullscreen = () => { if (!document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => {}); };

  return (
    <div className="tv" onClick={fullscreen}>
      <header className="tv-top">
        <div className="tv-brand"><span className="mark" /><div><strong>{d.club}</strong><small>{titles[active]}</small></div></div>
        <div className="tv-dots">
          {slides.length > 1 && slides.map((n) => <span key={n} className={n === active ? 'on' : ''}>{n === 'stand' ? 'Stand' : 'Wedstrijden'}</span>)}
        </div>
        <div className="tv-clock"><span>{clock}</span><small>{d.dateLabel}</small></div>
      </header>
      <main className="tv-slides">
        {slides.map((n) => (
          <section key={n} className={`slide${n === active ? ' active' : ''}`}>
            {n === 'wedstrijden' ? <Matches d={d} /> : <Standings d={d} />}
          </section>
        ))}
      </main>
      <div className="tv-timer">
        {slides.length > 1 && <span key={cycle} className="tv-timer-run" style={{ animationDuration: `${d.seconds}s` }} />}
      </div>
      <div className={`tv-hint${hint ? '' : ' gone'}`}>Klik voor volledig scherm</div>
    </div>
  );
}
