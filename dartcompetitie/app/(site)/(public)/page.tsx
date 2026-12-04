import { loadAll, computeStandings, currentEvening, eveningMatches, todayStr } from '@/lib/data';
import { nlDate } from '@/lib/format';
import { Podium, StandingsTable, Schedule, EveningTable } from '@/components/views';
import { AutoRefresh } from '@/components/client';

export const metadata = { title: 'Stand' };

export default async function StandPage() {
  const d = await loadAll();
  const rows = computeStandings(d);
  const ev = currentEvening(d);
  const showToday = !!ev && d.settings.public_show_today && eveningMatches(d, ev.id).length > 0;
  const time = new Intl.DateTimeFormat('nl-NL', { timeZone: 'Europe/Amsterdam', hour: '2-digit', minute: '2-digit' }).format(new Date());
  return (
    <>
      <AutoRefresh seconds={d.settings.refresh_seconds} />
      <div className="pagehead">
        <h1>Stand</h1>
        <p>{d.settings.competition_name} · live bijgewerkt</p>
      </div>
      <Podium rows={rows} />
      <div className={`grid ${showToday ? 'grid-2' : ''}`}>
        <section className="card">
          <div className="card-head">
            <h2>Stand</h2>
            <span className="muted small">Bijgewerkt {time}</span>
          </div>
          <StandingsTable rows={rows} hfMin={d.settings.high_finish_min} />
          <p className="muted small legend">Klik op een naam voor de statistieken.</p>
        </section>
        {showToday && ev && (
          <section className="card">
            <div className="card-head">
              <h2>{ev.date === todayStr() ? 'Vandaag' : 'Speeldag'} <small className="muted">{nlDate(ev.date)}</small></h2>
            </div>
            <Schedule d={d} eveningId={ev.id} />
            <h3 className="mt">Punten deze avond</h3>
            <EveningTable d={d} eveningId={ev.id} />
          </section>
        )}
      </div>
    </>
  );
}
