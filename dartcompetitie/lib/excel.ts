import 'server-only';
import ExcelJS from 'exceljs';

export const IMPORT_FIELDS = ['name', 'start_points', 'start_played', 'start_won', 'start_lost', 'start_legs_for', 'start_legs_against', 'start_180', 'start_hf'] as const;
export type ImportField = (typeof IMPORT_FIELDS)[number];
export type ImportRow = Partial<Record<ImportField, string | number>>;

export const IMPORT_LABELS: Record<ImportField, string> = {
  name: 'Naam', start_points: 'Punten', start_played: 'Gespeeld', start_won: 'Gewonnen', start_lost: 'Verloren',
  start_legs_for: 'Legs voor', start_legs_against: 'Legs tegen', start_180: '180', start_hf: 'Finishes',
};

// Herkende kolomnamen (kleine letters, zonder spaties/tekens)
const SYNONYMS: Record<ImportField, string[]> = {
  name: ['naam', 'speler', 'spelersnaam', 'name', 'player', 'spelers'],
  start_points: ['punten', 'pnt', 'pts', 'totaal', 'points', 'totaalpunten', 'puntentotaal', 'stand'],
  start_played: ['gespeeld', 'gesp', 'wedstrijden', 'played', 'gs', 'aantalwedstrijden'],
  start_won: ['gewonnen', 'gew', 'winst', 'won', 'w', 'wins'],
  start_lost: ['verloren', 'verl', 'verlies', 'lost', 'v', 'l'],
  start_legs_for: ['legsvoor', 'legsgewonnen', 'legsplus', 'lv', 'legsfor', 'legs'],
  start_legs_against: ['legstegen', 'legsverloren', 'legsmin', 'lt', 'legsagainst'],
  start_180: ['180', '180s', 'aantal180', '180en'],
  start_hf: ['finishes', 'hogefinishes', 'highfinishes', '100finishes', '100', 'uitgooiers', 'hf', 'finishes100'],
};

const norm = (s: unknown) => String(s ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');

function cellText(v: ExcelJS.CellValue): string {
  if (v === null || v === undefined) return '';
  if (typeof v === 'object') {
    if ('result' in v) return String(v.result ?? '');
    if ('richText' in v) return v.richText.map((r) => r.text).join('');
    if ('text' in v) return String(v.text);
    if (v instanceof Date) return v.toISOString();
  }
  return String(v).trim();
}

function parseCsv(text: string): string[][] {
  text = text.replace(/^﻿/, '');
  const first = text.split(/\r?\n/)[0] ?? '';
  const delim = (first.match(/;/g)?.length ?? 0) >= (first.match(/,/g)?.length ?? 0) ? ';' : ',';
  const rows: string[][] = [];
  let row: string[] = [], cur = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') { cur += '"'; i++; } else if (c === '"') q = false; else cur += c;
    } else if (c === '"') q = true;
    else if (c === delim) { row.push(cur.trim()); cur = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(cur.trim()); rows.push(row); row = []; cur = '';
    } else cur += c;
  }
  if (cur || row.length) { row.push(cur.trim()); rows.push(row); }
  return rows.filter((r) => r.some((x) => x !== ''));
}

export async function parseImportFile(filename: string, buf: Buffer): Promise<{ rows: ImportRow[]; fields: ImportField[] }> {
  const ext = filename.toLowerCase().split('.').pop();
  let grid: string[][] = [];
  if (ext === 'xls') throw new Error('Oud .xls-formaat wordt niet ondersteund. Open het bestand in Excel en kies "Opslaan als" → Excel-werkmap (.xlsx).');
  if (ext === 'csv') {
    grid = parseCsv(buf.toString('utf8'));
  } else {
    const wb = new ExcelJS.Workbook();
    try { await wb.xlsx.load(buf as unknown as ArrayBuffer); } catch { throw new Error('Kan het Excel-bestand niet openen. Is het een .xlsx-bestand?'); }
    const ws = wb.worksheets[0];
    if (!ws) throw new Error('Geen werkblad gevonden.');
    ws.eachRow({ includeEmpty: false }, (row) => {
      const vals = row.values as ExcelJS.CellValue[]; // index 1-based
      grid.push(vals.slice(1).map(cellText));
    });
  }
  let header = -1;
  let map: Partial<Record<ImportField, number>> = {};
  for (let r = 0; r < Math.min(15, grid.length) && header < 0; r++) {
    const m: Partial<Record<ImportField, number>> = {};
    grid[r].forEach((cell, ci) => {
      const n = norm(cell);
      for (const f of IMPORT_FIELDS) if (m[f] === undefined && SYNONYMS[f].includes(n)) { m[f] = ci; break; }
    });
    if (m.name !== undefined) { header = r; map = m; }
  }
  if (header < 0) throw new Error('Geen kolom "Naam" (of "Speler") gevonden in de eerste regels van het bestand.');
  const rows: ImportRow[] = [];
  for (const line of grid.slice(header + 1)) {
    const name = String(line[map.name!] ?? '').trim();
    if (!name || /^\d+([.,]\d+)?$/.test(name)) continue;
    const rec: ImportRow = { name: name.slice(0, 60) };
    for (const [f, ci] of Object.entries(map) as [ImportField, number][]) {
      if (f === 'name') continue;
      const v = Number(String(line[ci] ?? '').replace(',', '.'));
      rec[f] = Number.isFinite(v) ? Math.round(v) : 0;
    }
    rows.push(rec);
  }
  if (!rows.length) throw new Error('Geen spelers gevonden onder de kopregel.');
  return { rows, fields: IMPORT_FIELDS.filter((f) => map[f] !== undefined) };
}

/** Maakt een .xlsx met meerdere tabbladen; eerste rij = vetgedrukte kop. */
export async function buildWorkbook(sheets: Record<string, (string | number | null)[][]>): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  for (const [name, rows] of Object.entries(sheets)) {
    const ws = wb.addWorksheet(name.slice(0, 31), { views: [{ state: 'frozen', ySplit: 1 }] });
    rows.forEach((r) => ws.addRow(r));
    const head = ws.getRow(1);
    head.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    head.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFD1101A' } };
    ws.columns.forEach((col, i) => {
      const max = Math.max(6, ...rows.map((r) => String(r[i] ?? '').length + 2));
      col.width = Math.min(45, max);
    });
  }
  return Buffer.from(await wb.xlsx.writeBuffer());
}
