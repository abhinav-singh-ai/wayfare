import { useQuery } from '@tanstack/react-query';
import { formatDay, type WeatherCondition, type WeatherDay, type WeatherResponse } from '@wayfare/shared';
import { ErrorState, Skeleton, cn } from '@wayfare/ui';
import { Cloud, CloudFog, CloudLightning, CloudRain, CloudSun, Snowflake, Sun, type LucideIcon } from 'lucide-react';
import { api } from '../../lib/api';

const CONDITIONS: Record<WeatherCondition, { label: string; Icon: LucideIcon; tone: string }> = {
  sunny: { label: 'Sunny', Icon: Sun, tone: 'text-accent' },
  'partly-cloudy': { label: 'Partly cloudy', Icon: CloudSun, tone: 'text-sky' },
  cloudy: { label: 'Cloudy', Icon: Cloud, tone: 'text-muted' },
  rain: { label: 'Rain', Icon: CloudRain, tone: 'text-sky' },
  storm: { label: 'Storm', Icon: CloudLightning, tone: 'text-danger' },
  snow: { label: 'Snow', Icon: Snowflake, tone: 'text-sky' },
  fog: { label: 'Fog', Icon: CloudFog, tone: 'text-muted' },
};

/** Weather for the trip dates. The API says whether it is a live forecast or simulated. */
export function WeatherStrip({ tripId }: { tripId: string }) {
  const query = useQuery({
    queryKey: ['trip', tripId, 'weather'],
    queryFn: () => api.get<WeatherResponse>(`/trips/${tripId}/weather`),
  });

  return (
    <section aria-labelledby="overview-weather" className="space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="overview-weather" className="text-xs font-bold uppercase tracking-[0.14em] text-muted">
          Weather on the trip
        </h2>
        {query.data?.source === 'mock' && <p className="text-xs text-muted">Forecast is simulated · highs and lows in °C</p>}
        {query.data?.source === 'live' && (
          <p className="text-xs text-muted" data-testid="weather-source-live">
            Live forecast · Open-Meteo · highs and lows in °C
          </p>
        )}
      </div>

      {query.isLoading ? (
        <div className="flex gap-3 overflow-hidden">
          {Array.from({ length: 5 }, (_, i) => (
            <Skeleton key={i} className="h-40 min-w-[8.5rem] shrink-0" />
          ))}
        </div>
      ) : query.error ? (
        <ErrorState title="Could not load the weather" message={(query.error as Error).message} onRetry={() => query.refetch()} />
      ) : (
        <ul
          data-testid="weather-strip"
          aria-label="Daily forecast"
          className="-mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-2 sm:mx-0 sm:px-0"
        >
          {(query.data?.days ?? []).map((day) => (
            <WeatherCard key={day.date} day={day} />
          ))}
        </ul>
      )}
    </section>
  );
}

function WeatherCard({ day }: { day: WeatherDay }) {
  const { label, Icon, tone } = CONDITIONS[day.condition];
  return (
    <li
      data-testid={`weather-day-${day.date}`}
      className="flex min-w-[8.5rem] shrink-0 snap-start flex-col gap-3 rounded-2xl border border-line bg-card p-4 shadow-[0_1px_0_rgba(31,27,22,0.04)]"
    >
      <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-muted">{formatDay(day.date)}</p>
      <div className="flex items-center gap-2">
        <Icon className={cn('size-7 shrink-0', tone)} aria-hidden />
        <span className="text-xs font-semibold text-ink/80">{label}</span>
      </div>
      <p className="font-display text-2xl leading-none">
        {day.highC}°<span className="ml-1.5 text-base text-muted">{day.lowC}°</span>
      </p>
      <p className="text-xs text-muted">Rain {day.precipitationPct}%</p>
    </li>
  );
}
