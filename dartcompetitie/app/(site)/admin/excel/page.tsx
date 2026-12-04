import { requireAdmin } from '@/lib/auth';
import { IMPORT_LABELS } from '@/lib/excel';
import { ImportForm } from './form';

export const metadata = { title: 'Excel' };

export default async function ExcelPage() {
  await requireAdmin();
  return (
    <div className="grid grid-2">
      <section className="card">
        <h2>Importeren</h2>
        <ImportForm labels={IMPORT_LABELS} />
      </section>
      <section className="card">
        <h2>Exporteren</h2>
        <p>Download de complete stand en alle uitslagen als Excel-bestand met de tabbladen:</p>
        <ul className="small">
          <li><strong>Stand</strong>: positie, punten, bonuspunten, legs, 180&apos;s, finishes</li>
          <li><strong>Wedstrijden</strong>: alle wedstrijden met uitslag en punten</li>
          <li><strong>Legs</strong>: per leg de winnaar, pijlen en finish</li>
          <li><strong>Spelers (import)</strong>: zelfde opzet als de import (back-up of nieuw seizoen)</li>
        </ul>
        <a className="btn btn-primary" href="/api/export">⬇ Download stand (.xlsx)</a>
      </section>
    </div>
  );
}
