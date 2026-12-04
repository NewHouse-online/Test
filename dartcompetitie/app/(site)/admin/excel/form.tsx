'use client';
import { useActionState, useState } from 'react';
import { previewImport, confirmImport } from '@/lib/actions';

export function ImportForm({ labels }: { labels: Record<string, string> }) {
  const [state, action, pending] = useActionState(previewImport, {});
  const [dismissed, setDismissed] = useState<object | null>(null);
  const show = state?.rows && dismissed !== state;

  if (show && state.rows && state.fields) {
    const existing = new Set(state.existing ?? []);
    return (
      <>
        <p>Voorbeeld van <strong>{state.file}</strong>: {state.rows.length} spelers gevonden. Herkende kolommen: {state.fields.map((f) => labels[f]).join(', ')}.</p>
        <div className="tbl-wrap">
          <table className="tbl compact">
            <thead><tr>{state.fields.map((f) => <th key={f}>{labels[f]}</th>)}<th>Status</th></tr></thead>
            <tbody>
              {state.rows.map((r, i) => (
                <tr key={i}>
                  {state.fields!.map((f) => <td key={f}>{String(r[f as keyof typeof r] ?? '')}</td>)}
                  <td>{existing.has(String(r.name).toLowerCase()) ? <span className="badge">bijwerken</span> : <span className="badge badge-gespeeld">nieuw</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <form action={confirmImport} className="form">
          <input type="hidden" name="rows" value={JSON.stringify(state.rows)} />
          <input type="hidden" name="fields" value={JSON.stringify(state.fields)} />
          <label className="check"><input type="checkbox" name="with_stats" defaultChecked /> Punten en statistieken overnemen als startwaarden (de stand tot nu toe)</label>
          <div className="btns">
            <button className="btn btn-primary">Importeren</button>
            <button type="button" className="btn" onClick={() => setDismissed(state)}>Annuleren</button>
          </div>
        </form>
      </>
    );
  }
  return (
    <>
      <p>Upload een Excel-bestand (.xlsx) of CSV met je spelers en de tussenstand tot nu toe. De eerste rij moet kopjes bevatten. Herkende kolommen:</p>
      <p className="small"><strong>Naam</strong> (verplicht), Punten, Gespeeld, Gewonnen, Verloren, Legs voor, Legs tegen, 180, Finishes</p>
      {state?.error && <div className="flash flash-err">{state.error}</div>}
      <form action={action} className="form">
        <input type="file" name="file" accept=".xlsx,.csv" required />
        <button className="btn btn-primary" disabled={pending}>{pending ? 'Bezig met inlezen…' : 'Bestand inlezen'}</button>
      </form>
      <p className="small"><a href="/api/template">⬇ Download een voorbeeldbestand</a></p>
      <p className="muted small">Bestaande spelers (zelfde naam) worden bijgewerkt, nieuwe worden toegevoegd. Je krijgt eerst een voorbeeld te zien.</p>
    </>
  );
}
