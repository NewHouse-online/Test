import { requireAdmin } from '@/lib/auth';
import { getSettings } from '@/lib/data';
import { settingsAction } from '@/lib/actions';
import { legsToWin, resultPointsTable } from '@/lib/scoring';

export const metadata = { title: 'Instellingen' };

export default async function InstellingenPage() {
  await requireAdmin();
  const s = await getSettings();
  const rpt = resultPointsTable(s);
  const Section = ({ name }: { name: string }) => <input type="hidden" name="section" value={name} />;
  const empty = (n: number) => Array.from({ length: n }, () => ({ a: '', b: '' }));
  const slRows = [...s.short_leg_bonus.map((r) => ({ a: String(r.max_darts), b: String(r.points) })), ...empty(2)];
  const fbRows = [...s.finish_bonus.map((r) => ({ a: String(r.min), b: String(r.points) })), ...empty(3)];

  return (
    <div className="grid grid-2">
      <section className="card" id="points">
        <h2>Puntentelling</h2>
        <form action={settingsAction} className="form">
          <Section name="points" />
          <label>Legs nodig om te winnen <input type="number" name="legs_to_win" min={1} max={10} defaultValue={legsToWin(s)} className="w-sm" />
            <small className="muted">2 = best of 3</small></label>

          <h3>Punten per uitslag</h3>
          <div className="rowauto">
            {Object.entries(rpt).map(([k, v]) => {
              const [a, b] = k.split('-').map(Number);
              return <label key={k}>{a > b ? 'Winst' : 'Verlies'} {k}<input type="number" name={`rp_${k}`} defaultValue={v} /></label>;
            })}
          </div>

          <h3>Bonus snelle leg</h3>
          <p className="muted small">Leg gewonnen in maximaal X pijlen → bonuspunten. Bij meerdere regels telt de hoogste bonus. (&quot;minder dan 21 pijlen&quot; = max. 20)</p>
          <table className="tbl compact edit">
            <thead><tr><th>Max. pijlen</th><th>Bonuspunten</th></tr></thead>
            <tbody>{slRows.map((r, i) => <tr key={i}><td><input type="number" name="sl_darts" defaultValue={r.a} min={9} /></td><td><input type="number" name="sl_points" defaultValue={r.b} /></td></tr>)}</tbody>
          </table>

          <h3>Bonus hoge finish</h3>
          <p className="muted small">Finish vanaf X → bonuspunten. De hoogste passende regel telt. Leeg laten = regel verwijderen.</p>
          <table className="tbl compact edit">
            <thead><tr><th>Finish vanaf</th><th>Bonuspunten</th></tr></thead>
            <tbody>{fbRows.map((r, i) => <tr key={i}><td><input type="number" name="fb_min" defaultValue={r.a} min={2} max={170} /></td><td><input type="number" name="fb_points" defaultValue={r.b} /></td></tr>)}</tbody>
          </table>

          <div className="row2">
            <label>Bonuspunten per 180<input type="number" name="points_per_180" defaultValue={s.points_per_180} /></label>
            <label>&quot;Hoge finish&quot; in statistieken vanaf<input type="number" name="high_finish_min" defaultValue={s.high_finish_min} /></label>
          </div>
          <button className="btn btn-primary">Puntentelling opslaan</button>
          <p className="muted small">Let op: punten worden altijd opnieuw berekend met deze instellingen, ook voor al gespeelde wedstrijden.</p>
        </form>
      </section>

      <div>
        <section className="card" id="general">
          <h2>Algemeen</h2>
          <form action={settingsAction} className="form">
            <Section name="general" />
            <label>Naam vereniging<input name="club_name" defaultValue={s.club_name} /></label>
            <label>Naam competitie<input name="competition_name" defaultValue={s.competition_name} /></label>
            <div className="row2">
              <label>Wedstrijden per speler per avond<input type="number" name="matches_per_player" min={1} defaultValue={s.matches_per_player} /></label>
              <label>Standaard aantal borden<input type="number" name="default_boards" min={1} defaultValue={s.default_boards} /></label>
            </div>
            <label className="check"><input type="checkbox" name="use_writers" defaultChecked={s.use_writers} /> Schrijvers loten per wedstrijd</label>
            <label className="check"><input type="checkbox" name="public_show_today" defaultChecked={s.public_show_today} /> Schema en live scores van vandaag tonen op de openbare pagina</label>
            <label>Openbare pagina ververst elke (seconden)<input type="number" name="refresh_seconds" min={5} defaultValue={s.refresh_seconds} className="w-sm" /></label>
            <button className="btn btn-primary">Opslaan</button>
          </form>
        </section>

        <section className="card" id="tv">
          <h2>TV-scherm (narrowcasting)</h2>
          <p className="small">Open deze pagina op de TV in de kantine: <a href="/tv" target="_blank" rel="noreferrer"><strong>/tv</strong> ↗</a> (klik op het scherm voor volledig scherm).</p>
          <form action={settingsAction} className="form">
            <Section name="tv" />
            <label>Wat tonen?
              <select name="tv_mode" defaultValue={s.tv_mode}>
                <option value="wissel">Afwisselen: wedstrijden en stand om en om</option>
                <option value="wedstrijden">Vast: wedstrijden (bezig, straks, gespeeld)</option>
                <option value="stand">Vast: stand</option>
              </select>
            </label>
            <div className="row2">
              <label>Seconden per scherm (bij afwisselen)<input type="number" name="tv_seconds" min={5} max={600} defaultValue={s.tv_seconds} /></label>
              <label>Aantal gespeelde uitslagen tonen<input type="number" name="tv_results" min={0} max={30} defaultValue={s.tv_results} /></label>
            </div>
            <button className="btn btn-primary">Opslaan</button>
            <p className="muted small">Tip: met <code>/tv?scherm=stand</code> of <code>/tv?scherm=wedstrijden</code> zet je één TV vast op een scherm, los van deze instelling.</p>
          </form>
        </section>

        <section className="card" id="wachtwoord">
          <h2>Wachtwoord beheer</h2>
          <form action={settingsAction} className="form">
            <Section name="password" />
            <label>Huidig wachtwoord<input type="password" name="current" required autoComplete="current-password" /></label>
            <div className="row2">
              <label>Nieuw wachtwoord<input type="password" name="new" required minLength={6} autoComplete="new-password" /></label>
              <label>Herhaal nieuw<input type="password" name="new2" required minLength={6} autoComplete="new-password" /></label>
            </div>
            <button className="btn btn-primary">Wachtwoord wijzigen</button>
          </form>
        </section>

        <details className="card" id="reset">
          <summary><strong>Nieuw seizoen starten</strong></summary>
          <p className="muted small">Verwijdert alle speeldagen en uitslagen. Spelers blijven bestaan. Maak eerst een <a href="/api/export">Excel-export</a> als back-up.</p>
          <form action={settingsAction} className="form">
            <Section name="reset" />
            <label className="check"><input type="checkbox" name="reset_start" defaultChecked /> Ook startpunten/startstatistieken op 0 zetten</label>
            <label>Typ NIEUW SEIZOEN<input name="confirm" autoComplete="off" /></label>
            <button className="btn btn-danger">Alles wissen</button>
          </form>
        </details>
      </div>
    </div>
  );
}
