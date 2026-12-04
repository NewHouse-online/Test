'use server';

import bcrypt from 'bcryptjs';
import { redirect } from 'next/navigation';
import { query, one, valuesList } from './db';
import { getSettings, saveSetting } from './data';
import { createSession, requireAdmin } from './auth';
import { drawEvening, rescheduleEvening } from './drawdb';
import { legsToWin, matchPoints, validFinish } from './scoring';
import { parseImportFile, ImportRow, IMPORT_FIELDS } from './excel';

type FlashType = 'ok' | 'err' | 'warn';
const go = (path: string, msg?: string, t: FlashType = 'ok'): never => {
  if (!msg) redirect(path);
  const [base, hash] = path.split('#');
  redirect(`${base}${base.includes('?') ? '&' : '?'}msg=${encodeURIComponent(msg)}&t=${t}${hash ? '#' + hash : ''}`);
};
const str = (f: FormData, k: string) => String(f.get(k) ?? '').trim();
const int = (f: FormData, k: string, def = 0) => { const n = parseInt(str(f, k), 10); return Number.isFinite(n) ? n : def; };
const isDate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s);
const errMsg = (e: unknown) => (e instanceof Error ? e.message : String(e));

/* ---------------- Inloggen ---------------- */

export async function login(_: unknown, f: FormData): Promise<{ error?: string }> {
  const s = await getSettings();
  if (!bcrypt.compareSync(str(f, 'password'), s.admin_password_hash)) {
    await new Promise((r) => setTimeout(r, 800));
    return { error: 'Onjuist wachtwoord.' };
  }
  await createSession();
  redirect('/admin');
}

/* ---------------- Speeldagen ---------------- */

export async function createEvening(f: FormData) {
  await requireAdmin();
  const s = await getSettings();
  const date = str(f, 'date');
  const ids = [...new Set(f.getAll('players').map(Number).filter(Boolean))];
  const boards = Math.max(1, int(f, 'boards', 1));
  const k = Math.max(1, int(f, 'matches_per_player', s.matches_per_player));
  if (!isDate(date)) go('/admin', 'Kies een geldige datum.', 'err');
  if (ids.length < 2) go('/admin', 'Selecteer minimaal 2 aanwezige spelers.', 'err');
  const ev = await one<{ id: number }>("INSERT INTO evenings(date, boards, matches_per_player, status) VALUES($1,$2,$3,'open') RETURNING id", [date, boards, k]);
  const v = valuesList(ids.map((p) => [ev!.id, p]));
  await query(`INSERT INTO evening_players(evening_id, player_id) VALUES ${v.sql}`, v.params);
  let err = '';
  try { await drawEvening(ev!.id); } catch (e) { err = errMsg(e); }
  if (err) go(`/admin/speeldag/${ev!.id}`, err, 'err');
  go(`/admin/speeldag/${ev!.id}`, 'Loting gedaan. Succes!');
}

export async function eveningAction(f: FormData) {
  await requireAdmin();
  const id = int(f, 'id');
  const action = str(f, 'action');
  const path = `/admin/speeldag/${id}`;
  let msg = ''; let type: FlashType = 'ok';
  try {
    const started = (await query("SELECT 1 FROM matches WHERE evening_id = $1 AND status <> 'gepland' LIMIT 1", [id])).length > 0;
    switch (action) {
      case 'boards': {
        const b = Math.max(1, Math.min(20, int(f, 'boards', 1)));
        await query('UPDATE evenings SET boards = $1 WHERE id = $2', [b, id]);
        await rescheduleEvening(id);
        msg = `Planning aangepast voor ${b} ${b === 1 ? 'bord' : 'borden'}. Schrijvers van nog niet gespeelde wedstrijden zijn opnieuw geloot.`;
        break;
      }
      case 'redraw': {
        if (started) throw new Error('Er zijn al wedstrijden gestart; opnieuw loten kan niet meer.');
        if (f.has('with_players')) {
          const ids = [...new Set(f.getAll('players').map(Number).filter(Boolean))];
          if (ids.length < 2) throw new Error('Selecteer minimaal 2 spelers.');
          await query('DELETE FROM evening_players WHERE evening_id = $1', [id]);
          const v = valuesList(ids.map((p) => [id, p]));
          await query(`INSERT INTO evening_players(evening_id, player_id) VALUES ${v.sql}`, v.params);
          await query('UPDATE evenings SET matches_per_player = $1 WHERE id = $2', [Math.max(1, int(f, 'matches_per_player', 4)), id]);
        }
        await drawEvening(id);
        msg = 'Opnieuw geloot.';
        break;
      }
      case 'add_match': {
        const p1 = int(f, 'p1'), p2 = int(f, 'p2'), w = int(f, 'writer') || null;
        if (!p1 || !p2 || p1 === p2) throw new Error('Kies twee verschillende spelers.');
        if (w === p1 || w === p2) throw new Error('De schrijver kan niet zelf meespelen.');
        const r = ((await one<{ m: number }>('SELECT COALESCE(MAX(round),0) AS m FROM matches WHERE evening_id = $1', [id]))?.m ?? 0) + 1;
        await query('INSERT INTO matches(evening_id, round, board, player1_id, player2_id, writer_id) VALUES($1,$2,1,$3,$4,$5)', [id, r, p1, p2, w]);
        await query('INSERT INTO evening_players(evening_id, player_id) VALUES($1,$2),($1,$3) ON CONFLICT DO NOTHING', [id, p1, p2]);
        msg = `Extra wedstrijd toegevoegd in ronde ${r}.`;
        break;
      }
      case 'close': await query("UPDATE evenings SET status = 'afgerond' WHERE id = $1", [id]); msg = 'Speeldag afgerond.'; break;
      case 'reopen': await query("UPDATE evenings SET status = 'open' WHERE id = $1", [id]); msg = 'Speeldag weer geopend.'; break;
      case 'date': {
        const d = str(f, 'date');
        if (!isDate(d)) throw new Error('Ongeldige datum.');
        await query('UPDATE evenings SET date = $1 WHERE id = $2', [d, id]);
        msg = 'Datum aangepast.';
        break;
      }
      case 'delete': {
        if (str(f, 'confirm') !== 'VERWIJDER') throw new Error('Typ VERWIJDER om te bevestigen.');
        await query('DELETE FROM evenings WHERE id = $1', [id]);
        return go('/admin', 'Speeldag verwijderd.');
      }
    }
  } catch (e) {
    if (isRedirect(e)) throw e;
    msg = errMsg(e); type = 'err';
  }
  go(path, msg, type);
}

function isRedirect(e: unknown): boolean {
  return typeof e === 'object' && e !== null && 'digest' in e && String((e as { digest: unknown }).digest).startsWith('NEXT_REDIRECT');
}

/* ---------------- Uitslag ---------------- */

export async function saveResult(f: FormData) {
  await requireAdmin();
  const id = int(f, 'id');
  const action = str(f, 'action') || 'save';
  const m = await one('SELECT * FROM matches WHERE id = $1', [id]);
  if (!m) go('/admin');
  const path = `/admin/wedstrijd/${id}`;
  const s = await getSettings();

  if (action === 'reset') {
    await query('DELETE FROM legs WHERE match_id = $1', [id]);
    await query('DELETE FROM match_180s WHERE match_id = $1', [id]);
    await query("UPDATE matches SET legs1 = 0, legs2 = 0, status = 'gepland', updated_at = now() WHERE id = $1", [id]);
    go(path, 'Uitslag gewist.');
  }

  const p1: number = m!.player1_id, p2: number = m!.player2_id;
  const W = legsToWin(s);
  const legs: { leg_no: number; winner: number; darts: number | null; finish: number | null }[] = [];
  let w1 = 0, w2 = 0, finished = false;
  let error = '';
  for (let i = 1; i <= 2 * W - 1 && !error; i++) {
    const win = int(f, `winner_${i}`);
    const darts = str(f, `darts_${i}`), finish = str(f, `finish_${i}`);
    if (!win) { if (darts || finish) error = `Leg ${i}: kies wie de leg gewonnen heeft.`; continue; }
    if (win !== p1 && win !== p2) { error = `Leg ${i}: ongeldige winnaar.`; break; }
    if (finished) { error = `Leg ${i}: de wedstrijd was al beslist.`; break; }
    const d = darts ? parseInt(darts, 10) : null;
    const fi = finish ? parseInt(finish, 10) : null;
    if (d !== null && (d < 9 || d > 150)) { error = `Leg ${i}: aantal pijlen moet tussen 9 en 150 liggen.`; break; }
    if (fi !== null && !validFinish(fi)) { error = `Leg ${i}: ${fi} is geen geldige finish.`; break; }
    legs.push({ leg_no: legs.length + 1, winner: win, darts: d, finish: fi });
    if (win === p1) w1++; else w2++;
    if (w1 >= W || w2 >= W) finished = true;
  }
  const s180: Record<number, number> = { [p1]: Math.max(0, int(f, `s180_${p1}`)), [p2]: Math.max(0, int(f, `s180_${p2}`)) };
  const writer = int(f, 'writer') || null;
  if (!error && (writer === p1 || writer === p2)) error = 'De schrijver kan niet zelf meespelen.';
  if (error) go(path, error, 'err');

  const status = finished ? 'gespeeld' : legs.length || action === 'start' || s180[p1] + s180[p2] > 0 ? 'bezig' : 'gepland';
  await query('DELETE FROM legs WHERE match_id = $1', [id]);
  if (legs.length) {
    const v = valuesList(legs.map((l) => [id, l.leg_no, l.winner, l.darts, l.finish]));
    await query(`INSERT INTO legs(match_id, leg_no, winner_id, darts, finish) VALUES ${v.sql}`, v.params);
  }
  await query('DELETE FROM match_180s WHERE match_id = $1', [id]);
  const c180 = Object.entries(s180).filter(([, c]) => c > 0);
  if (c180.length) {
    const v = valuesList(c180.map(([pid, c]) => [id, Number(pid), c]));
    await query(`INSERT INTO match_180s(match_id, player_id, count) VALUES ${v.sql}`, v.params);
  }
  await query('UPDATE matches SET legs1=$1, legs2=$2, status=$3, writer_id=$4, board=$5, round=$6, updated_at=now() WHERE id=$7',
    [w1, w2, status, writer, Math.max(1, int(f, 'board', m!.board)), Math.max(1, int(f, 'round', m!.round)), id]);

  if (status === 'gespeeld') {
    const names = new Map((await query('SELECT id, name FROM players WHERE id = ANY($1::int[])', [[p1, p2]])).map((r) => [r.id, r.name]));
    const pt = matchPoints(s, { player1_id: p1, player2_id: p2, legs1: w1, legs2: w2, status, legs, s180 });
    go(`/admin/speeldag/${m!.evening_id}`, `${names.get(p1)} ${w1}-${w2} ${names.get(p2)} opgeslagen: ${names.get(p1)} +${pt[p1].total}, ${names.get(p2)} +${pt[p2].total} punten.`);
  }
  go(path, status === 'bezig' ? 'Tussenstand opgeslagen (live zichtbaar op de openbare pagina en de TV).' : 'Opgeslagen.');
}

/* ---------------- Spelers ---------------- */

const START_FIELDS = ['start_points', 'start_played', 'start_won', 'start_lost', 'start_legs_for', 'start_legs_against', 'start_180', 'start_hf'] as const;

export async function playersAction(f: FormData) {
  await requireAdmin();
  const action = str(f, 'action');
  let msg = ''; let type: FlashType = 'ok'; let anchor = '';
  try {
    if (action === 'add') {
      const names = str(f, 'names').split(/\r?\n/).map((n) => n.trim().slice(0, 60)).filter(Boolean);
      let n = 0;
      for (const name of names) {
        const r = await query('INSERT INTO players(name) VALUES($1) ON CONFLICT DO NOTHING RETURNING id', [name]);
        n += r.length;
      }
      msg = `${n} speler(s) toegevoegd.` + (names.length > n ? ' (Bestaande namen overgeslagen.)' : '');
    } else if (action === 'edit') {
      const id = int(f, 'id');
      const name = str(f, 'name');
      if (!name) throw new Error('Naam mag niet leeg zijn.');
      const vals = START_FIELDS.map((k) => int(f, k));
      await query(
        `UPDATE players SET name = $1, active = $2, ${START_FIELDS.map((k, i) => `${k} = $${i + 3}`).join(', ')} WHERE id = $${START_FIELDS.length + 3}`,
        [name, f.has('active'), ...vals, id],
      );
      msg = 'Speler opgeslagen.'; anchor = `#p${id}`;
    } else if (action === 'delete') {
      const id = int(f, 'id');
      const used = (await query('SELECT 1 FROM matches WHERE player1_id = $1 OR player2_id = $1 LIMIT 1', [id])).length > 0;
      if (used) {
        await query('UPDATE players SET active = FALSE WHERE id = $1', [id]);
        msg = 'Deze speler heeft al wedstrijden gespeeld en is daarom op inactief gezet (verdwijnt uit de loting).'; type = 'warn';
      } else {
        await query('UPDATE matches SET writer_id = NULL WHERE writer_id = $1', [id]);
        await query('DELETE FROM players WHERE id = $1', [id]);
        msg = 'Speler verwijderd.';
      }
    }
  } catch (e) {
    msg = /unique|duplicate/i.test(errMsg(e)) ? 'Er bestaat al een speler met die naam.' : errMsg(e); type = 'err';
  }
  go('/admin/spelers' + anchor, msg, type);
}

/* ---------------- Excel-import ---------------- */

export async function previewImport(_: unknown, f: FormData): Promise<{ error?: string; rows?: ImportRow[]; fields?: string[]; existing?: string[]; file?: string }> {
  await requireAdmin();
  const file = f.get('file');
  if (!(file instanceof File) || !file.size) return { error: 'Geen bestand ontvangen.' };
  try {
    const { rows, fields } = await parseImportFile(file.name, Buffer.from(await file.arrayBuffer()));
    const existing = (await query('SELECT lower(name) AS n FROM players')).map((r) => r.n as string);
    return { rows, fields, existing, file: file.name };
  } catch (e) {
    return { error: errMsg(e) };
  }
}

export async function confirmImport(f: FormData) {
  await requireAdmin();
  const rows = JSON.parse(str(f, 'rows') || '[]') as ImportRow[];
  const fields = (JSON.parse(str(f, 'fields') || '[]') as string[]).filter((x): x is (typeof IMPORT_FIELDS)[number] => (IMPORT_FIELDS as readonly string[]).includes(x) && x !== 'name');
  const withStats = f.has('with_stats');
  let created = 0, updated = 0;
  for (const r of rows) {
    const name = String(r.name ?? '').trim().slice(0, 60);
    if (!name) continue;
    let p = await one('SELECT id FROM players WHERE lower(name) = lower($1)', [name]);
    if (!p) { p = await one('INSERT INTO players(name) VALUES($1) RETURNING id', [name]); created++; } else updated++;
    if (withStats && fields.length) {
      await query(`UPDATE players SET ${fields.map((k, i) => `${k} = $${i + 1}`).join(', ')}, active = TRUE WHERE id = $${fields.length + 1}`,
        [...fields.map((k) => Math.round(Number(r[k]) || 0)), p!.id]);
    }
  }
  go('/admin/spelers', `Import klaar: ${created} nieuwe speler(s), ${updated} bestaande bijgewerkt.`);
}

/* ---------------- Instellingen ---------------- */

export async function settingsAction(f: FormData) {
  await requireAdmin();
  const section = str(f, 'section');
  let msg = ''; let type: FlashType = 'ok';
  try {
    const s = await getSettings();
    if (section === 'general') {
      await saveSetting('club_name', str(f, 'club_name') || 'Dartvereniging');
      await saveSetting('competition_name', str(f, 'competition_name'));
      await saveSetting('refresh_seconds', Math.max(5, int(f, 'refresh_seconds', 30)));
      await saveSetting('public_show_today', f.has('public_show_today'));
      await saveSetting('matches_per_player', Math.max(1, int(f, 'matches_per_player', 4)));
      await saveSetting('default_boards', Math.max(1, int(f, 'default_boards', 2)));
      await saveSetting('use_writers', f.has('use_writers'));
      msg = 'Instellingen opgeslagen.';
    } else if (section === 'tv') {
      const mode = str(f, 'tv_mode');
      await saveSetting('tv_mode', ['wissel', 'wedstrijden', 'stand'].includes(mode) ? mode : 'wissel');
      await saveSetting('tv_seconds', Math.max(5, Math.min(600, int(f, 'tv_seconds', 20))));
      await saveSetting('tv_results', Math.max(0, Math.min(30, int(f, 'tv_results', 8))));
      msg = 'TV-instellingen opgeslagen. Het TV-scherm neemt ze binnen enkele seconden over.';
    } else if (section === 'points') {
      const W = Math.max(1, Math.min(10, int(f, 'legs_to_win', 2)));
      const rp: Record<string, number> = {};
      for (const [k, v] of f.entries()) {
        const m = /^rp_(\d+-\d+)$/.exec(k);
        if (m) rp[m[1]] = parseInt(String(v), 10) || 0;
      }
      await saveSetting('result_points', rp);
      if (W !== legsToWin(s)) { await saveSetting('legs_to_win', W); msg = 'Aantal legs gewijzigd: controleer de punten per uitslag. '; type = 'warn'; }
      const rows = (a: string, b: string) => {
        const xs = f.getAll(a).map(String), ys = f.getAll(b).map(String);
        return xs.map((x, i) => [x, ys[i] ?? ''] as const).filter(([x, y]) => x !== '' && y !== '').map(([x, y]) => [parseInt(x, 10), parseInt(y, 10)] as const).sort((p, q) => p[0] - q[0]);
      };
      await saveSetting('short_leg_bonus', rows('sl_darts', 'sl_points').map(([max_darts, points]) => ({ max_darts, points })));
      await saveSetting('finish_bonus', rows('fb_min', 'fb_points').map(([min, points]) => ({ min, points })));
      await saveSetting('points_per_180', int(f, 'points_per_180'));
      await saveSetting('high_finish_min', Math.max(2, int(f, 'high_finish_min', 100)));
      msg += 'Puntentelling opgeslagen. De stand is direct herberekend.';
    } else if (section === 'password') {
      if (!bcrypt.compareSync(str(f, 'current'), s.admin_password_hash)) throw new Error('Huidig wachtwoord klopt niet.');
      if (str(f, 'new').length < 6) throw new Error('Nieuw wachtwoord moet minimaal 6 tekens zijn.');
      if (str(f, 'new') !== str(f, 'new2')) throw new Error('De nieuwe wachtwoorden zijn niet gelijk.');
      const hash = bcrypt.hashSync(str(f, 'new'), 10);
      await saveSetting('admin_password_hash', hash);
      await saveSetting('admin_password_default', false);
      await createSession(hash); // nieuwe sleutel -> opnieuw inloggen voor deze browser
      msg = 'Wachtwoord gewijzigd. Andere apparaten zijn uitgelogd.';
    } else if (section === 'reset') {
      if (str(f, 'confirm') !== 'NIEUW SEIZOEN') throw new Error('Typ NIEUW SEIZOEN om te bevestigen.');
      await query('DELETE FROM evenings');
      if (f.has('reset_start')) await query(`UPDATE players SET ${START_FIELDS.map((k) => `${k} = 0`).join(', ')}`);
      msg = 'Alle speeldagen en uitslagen zijn verwijderd. Spelers zijn behouden.';
    }
  } catch (e) {
    msg = errMsg(e); type = 'err';
  }
  go('/admin/instellingen' + (section ? '#' + section : ''), msg, type);
}
