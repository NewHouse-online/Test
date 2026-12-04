'use client';
import { useMemo, useState } from 'react';

type P = { id: number; name: string };

/** Spelers aanvinken + live info over aantal wedstrijden/rondes. */
export function PlayerPicker({ players, lastIds, defaultBoards, defaultK, useWriters, checked: initial = [], showInfo = true }:
  { players: P[]; lastIds?: number[]; defaultBoards?: number; defaultK?: number; useWriters: boolean; checked?: number[]; showInfo?: boolean }) {
  const [checked, setChecked] = useState<Set<number>>(new Set(initial));
  const [boards, setBoards] = useState(defaultBoards ?? 2);
  const [k, setK] = useState(defaultK ?? 4);
  const n = checked.size;
  const info = useMemo(() => {
    if (n < 2) return '';
    const matches = Math.floor((n * k) / 2);
    const maxB = Math.max(1, Math.floor(n / (useWriters ? 3 : 2)));
    const b = Math.min(boards, maxB);
    return `${n} spelers × ${k} wedstrijden = ${matches} wedstrijden. Met ${b} bord(en) tegelijk ± ${Math.ceil(matches / b)} rondes.` +
      (boards > maxB ? ` (Max. ${maxB} borden tegelijk${useWriters ? ' omdat er per wedstrijd ook een schrijver nodig is' : ''}.)` : '') +
      ((n * k) % 2 ? ' Eén speler speelt één wedstrijd minder (oneven aantal).' : '');
  }, [n, k, boards, useWriters]);
  const toggle = (id: number) => setChecked((s) => { const c = new Set(s); if (c.has(id)) c.delete(id); else c.add(id); return c; });
  return (
    <>
      {defaultBoards !== undefined && (
        <div className="row3">
          <label>Datum<input type="date" name="date" defaultValue={new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Amsterdam' }).format(new Date())} required /></label>
          <label>Aantal borden<input type="number" name="boards" min={1} max={20} value={boards} onChange={(e) => setBoards(+e.target.value || 1)} required /></label>
          <label>Wedstrijden p.p.<input type="number" name="matches_per_player" min={1} max={20} value={k} onChange={(e) => setK(+e.target.value || 1)} required /></label>
        </div>
      )}
      <div className="pick-head">
        <strong>Wie is er aanwezig? <span className="muted">{n} geselecteerd</span></strong>
        <span className="btns">
          <button type="button" className="btn btn-sm" onClick={() => setChecked(new Set(players.map((p) => p.id)))}>Iedereen</button>
          {lastIds && lastIds.length > 0 && <button type="button" className="btn btn-sm" onClick={() => setChecked(new Set(lastIds))}>Zelfde als vorige keer</button>}
          <button type="button" className="btn btn-sm" onClick={() => setChecked(new Set())}>Niemand</button>
        </span>
      </div>
      <div className="pick">
        {players.map((p) => (
          <label key={p.id} className="pick-item">
            <input type="checkbox" name="players" value={p.id} checked={checked.has(p.id)} onChange={() => toggle(p.id)} />
            <span>{p.name}</span>
          </label>
        ))}
      </div>
      {showInfo && <p className="muted small">{info}</p>}
    </>
  );
}
