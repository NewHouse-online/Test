'use client';
import { useState } from 'react';
import { saveResult } from '@/lib/actions';
import { ScoreConfig, Leg, legsToWin, matchPoints, shortLegPoints, finishPoints } from '@/lib/scoring';

type M = { id: number; p1: number; p2: number; n1: string; n2: string; status: string; round: number; board: number; writer: number | null; legs: Leg[]; s180: Record<number, number> };
type Row = { winner: number; darts: string; finish: string };

export function ResultForm({ match: m, writers, score }: { match: M; writers: { id: number; name: string }[]; score: ScoreConfig }) {
  const W = legsToWin(score);
  const max = 2 * W - 1;
  const [rows, setRows] = useState<Row[]>(() => Array.from({ length: max }, (_, i) => {
    const l = m.legs.find((x) => x.leg_no === i + 1);
    return { winner: l?.winner ?? 0, darts: l?.darts ? String(l.darts) : '', finish: l?.finish ? String(l.finish) : '' };
  }));
  const [s180, setS180] = useState<Record<number, string>>({ [m.p1]: String(m.s180[m.p1] ?? 0), [m.p2]: String(m.s180[m.p2] ?? 0) });
  const set = (i: number, patch: Partial<Row>) => setRows((r) => r.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  const names: Record<number, string> = { [m.p1]: m.n1, [m.p2]: m.n2 };

  // live voorbeeld
  let w1 = 0, w2 = 0, decidedAt = -1;
  const legs: Leg[] = [];
  rows.forEach((r, i) => {
    if (!r.winner || decidedAt >= 0) return;
    legs.push({ leg_no: legs.length + 1, winner: r.winner, darts: parseInt(r.darts, 10) || null, finish: parseInt(r.finish, 10) || null });
    if (r.winner === m.p1) w1++; else w2++;
    if (w1 >= W || w2 >= W) decidedAt = i;
  });
  const decided = decidedAt >= 0;
  const pts = matchPoints(score, { player1_id: m.p1, player2_id: m.p2, legs1: w1, legs2: w2, status: decided ? 'gespeeld' : 'bezig', legs,
    s180: { [m.p1]: parseInt(s180[m.p1], 10) || 0, [m.p2]: parseInt(s180[m.p2], 10) || 0 } });
  const preview = !w1 && !w2 ? '' : `${m.n1} ${w1} - ${w2} ${m.n2}` + (decided ? `  →  ${m.n1} ${pts[m.p1].total} pnt, ${m.n2} ${pts[m.p2].total} pnt` : '  (nog bezig)');

  return (
    <form action={saveResult} className="form">
      <input type="hidden" name="id" value={m.id} />
      <div className="legs">
        {rows.map((r, i) => {
          const sb = r.winner ? shortLegPoints(score, parseInt(r.darts, 10)) : 0;
          const fb = r.winner ? finishPoints(score, parseInt(r.finish, 10)) : 0;
          const disabled = decided && i > decidedAt && !r.winner;
          return (
            <div key={i} className={`leg${disabled ? ' leg-disabled' : ''}`}>
              <div className="leg-no">Leg {i + 1}</div>
              <div className="seg">
                {[m.p1, m.p2, 0].map((p) => (
                  <label key={p} className={p === 0 ? 'seg-none' : ''}>
                    <input type="radio" name={`winner_${i + 1}`} value={p} checked={r.winner === p} onChange={() => set(i, { winner: p })} />
                    <span>{p ? names[p] : '–'}</span>
                  </label>
                ))}
              </div>
              <label className="small-field">Pijlen<input type="number" name={`darts_${i + 1}`} min={9} max={150} inputMode="numeric" placeholder="bv. 18" value={r.darts} onChange={(e) => set(i, { darts: e.target.value })} /></label>
              <label className="small-field">Finish<input type="number" name={`finish_${i + 1}`} min={2} max={170} inputMode="numeric" placeholder="bv. 121" value={r.finish} onChange={(e) => set(i, { finish: e.target.value })} /></label>
              {(sb > 0 || fb > 0) && <span className="leg-bonus">🎯 {names[r.winner]}: {[sb && `+${sb} snelle leg`, fb && `+${fb} finish`].filter(Boolean).join(', ')}</span>}
            </div>
          );
        })}
      </div>

      <div className="row3">
        {[m.p1, m.p2].map((p) => (
          <label key={p}>180&apos;s {names[p]}<input type="number" name={`s180_${p}`} min={0} max={30} inputMode="numeric" value={s180[p]} onChange={(e) => setS180((x) => ({ ...x, [p]: e.target.value }))} /></label>
        ))}
        <label>Schrijver<select name="writer" defaultValue={m.writer ?? ''}>
          <option value="">–</option>
          {writers.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
        </select></label>
      </div>
      <div className="row3">
        <label>Ronde<input type="number" name="round" min={1} defaultValue={m.round} /></label>
        <label>Bord<input type="number" name="board" min={1} defaultValue={m.board} /></label>
        <div />
      </div>

      {preview && <div className="preview">{preview}</div>}

      <div className="btns">
        <button className="btn btn-primary btn-lg" name="action" value="save">Opslaan</button>
        {m.status === 'gepland' && <button className="btn" name="action" value="start">▶ Markeer als bezig</button>}
        {m.status !== 'gepland' && <button className="btn btn-danger" name="action" value="reset" onClick={(e) => { if (!confirm('Uitslag van deze wedstrijd wissen?')) e.preventDefault(); }}>Uitslag wissen</button>}
      </div>
      <p className="muted small">Pijlen en finish zijn optioneel en gaan over de winnaar van de leg. Pijlen invullen = bonus bij een snelle leg; finish invullen = bonus bij een hoge finish.</p>
    </form>
  );
}
