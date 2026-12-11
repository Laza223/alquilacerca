import { formatDateLong } from "@/lib/dates";

/**
 * P-51: visitas totales y por día (últimos 14 días) y personas que tocaron "Contactar por
 * WhatsApp". Las barras son una ayuda visual: los números también se leen como lista.
 */
export function ListingMetrics({
  views,
  contacts,
  dailyViews,
}: {
  views: number;
  contacts: number;
  dailyViews: { date: string; views: number }[];
}) {
  const max = Math.max(1, ...dailyViews.map((day) => day.views));
  const label = (date: string) => formatDateLong(new Date(`${date}T15:00:00Z`));
  return (
    <section aria-labelledby="metrics-title" className="flex flex-col gap-4">
      <h2 id="metrics-title" className="type-h3 text-text">
        Cómo le va
      </h2>
      <dl className="grid grid-cols-2 gap-3">
        <div className="rounded-xl border border-border bg-surface p-3">
          <dt className="type-small text-text-muted">Visitas</dt>
          <dd className="text-2xl font-bold text-text tabular-nums" data-testid="metric-views">
            {views}
          </dd>
        </div>
        <div className="rounded-xl border border-border bg-surface p-3">
          <dt className="type-small text-text-muted">Te escribieron</dt>
          <dd className="text-2xl font-bold text-text tabular-nums" data-testid="metric-contacts">
            {contacts}
          </dd>
        </div>
      </dl>
      <div className="flex flex-col gap-2">
        <p className="type-small text-text-muted">Visitas por día, últimos 14 días</p>
        <ol className="flex h-20 items-end gap-1" aria-label="Visitas por día">
          {dailyViews.map((day) => (
            <li
              key={day.date}
              className="flex h-full flex-1 flex-col justify-end"
              title={`${label(day.date)}: ${day.views}`}
            >
              <span className="sr-only">
                {label(day.date)}: {day.views === 1 ? "1 visita" : `${day.views} visitas`}
              </span>
              <span
                aria-hidden
                className={
                  day.views === 0
                    ? "w-full rounded-t-sm bg-border"
                    : "w-full rounded-t-sm bg-primary"
                }
                style={{ height: day.views === 0 ? "2px" : `${(day.views / max) * 100}%` }}
              />
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
