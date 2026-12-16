import L from 'leaflet';
import { useEffect, useMemo, useRef, useState } from 'react';
import { MapContainer, Marker, Polyline, Popup, TileLayer, useMap } from 'react-leaflet';
import { Link } from 'react-router';
import { dayDate, formatDay, STOP_KIND_LABELS } from '@wayfare/shared';
import { dayColor } from '../../lib/trips';
import { formatTimeSpan, groupByDay, snippet, type LocatedStop } from './helpers';

export interface FocusRequest {
  id: string;
  nonce: number;
}

interface Props {
  stops: LocatedStop[]; // visible, located
  orders: Map<string, number | null>;
  selectedId: string | null;
  focus: FocusRequest | null;
  onSelect: (id: string | null) => void;
  startDate: string;
}

function pinIcon(dayIndex: number | null, order: number | null, selected: boolean): L.DivIcon {
  const color = dayColor(dayIndex);
  const size = 30;
  const inner = order === null ? '<i></i>' : String(order);
  return L.divIcon({
    className: `wf-pin${selected ? ' wf-pin--sel' : ''}`,
    html: `<div class="wf-pin__dot" style="background:${color};--pin-color:${color}">${inner}</div>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    popupAnchor: [0, -size / 2 - (selected ? 8 : 2)],
  });
}

function FitBounds({ stops }: { stops: LocatedStop[] }) {
  const map = useMap();
  const key = stops.map((s) => s.id).join('|');
  useEffect(() => {
    if (stops.length === 0) return;
    if (stops.length === 1) {
      map.setView([stops[0]!.lat, stops[0]!.lng], 15, { animate: true });
      return;
    }
    map.fitBounds(L.latLngBounds(stops.map((s) => [s.lat, s.lng] as [number, number])), { padding: [48, 48], maxZoom: 16, animate: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, map]);
  return null;
}

function FocusController({ focus, stops, markers }: { focus: FocusRequest | null; stops: LocatedStop[]; markers: React.RefObject<Map<string, L.Marker>> }) {
  const map = useMap();
  useEffect(() => {
    if (!focus) return;
    const stop = stops.find((s) => s.id === focus.id);
    if (!stop) return;
    let opened = false;
    const open = () => {
      if (opened) return;
      opened = true;
      markers.current.get(stop.id)?.openPopup();
    };
    map.once('moveend', open);
    map.flyTo([stop.lat, stop.lng], Math.max(map.getZoom(), 15), { duration: 0.8 });
    const t = window.setTimeout(open, 1400);
    return () => {
      map.off('moveend', open);
      window.clearTimeout(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focus?.nonce]);
  return null;
}

function ClearOnMapClick({ onClear }: { onClear: () => void }) {
  const map = useMap();
  useEffect(() => {
    map.on('click', onClear);
    return () => void map.off('click', onClear);
  }, [map, onClear]);
  return null;
}

export function MapView({ stops, orders, selectedId, focus, onSelect, startDate }: Props) {
  const markers = useRef(new Map<string, L.Marker>());
  const [tilesFailed, setTilesFailed] = useState(false);

  const routes = useMemo(
    () => groupByDay(stops).filter((g) => g.dayIndex !== null && g.stops.length > 1),
    [stops],
  );

  return (
    <div className="relative h-full w-full">
      <MapContainer center={[38.72, -9.14]} zoom={11} scrollWheelZoom className="h-full w-full" data-testid="leaflet-map">
        <TileLayer
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          maxZoom={19}
          eventHandlers={{ tileerror: () => setTilesFailed(true), tileload: () => setTilesFailed(false) }}
        />
        <FitBounds stops={stops} />
        <FocusController focus={focus} stops={stops} markers={markers} />
        <ClearOnMapClick onClear={() => onSelect(null)} />

        {routes.map((g) => (
          <Polyline
            key={`route-${g.dayIndex}`}
            positions={g.stops.map((s) => [s.lat, s.lng] as [number, number])}
            pathOptions={{ color: dayColor(g.dayIndex).replace(/^var\((.*)\)$/, (_, v: string) => getCssVar(v)), weight: 4, opacity: 0.75, dashArray: '1 9', lineCap: 'round' }}
          />
        ))}

        {stops.map((s) => {
          const selected = s.id === selectedId;
          const span = formatTimeSpan(s);
          return (
            <Marker
              key={s.id}
              position={[s.lat, s.lng]}
              icon={pinIcon(s.dayIndex, orders.get(s.id) ?? null, selected)}
              zIndexOffset={selected ? 1000 : 0}
              title={s.title}
              ref={(m) => {
                if (m) markers.current.set(s.id, m);
                else markers.current.delete(s.id);
              }}
              eventHandlers={{
                click: () => onSelect(s.id),
                popupclose: () => onSelect(null),
              }}
            >
              <Popup minWidth={200} maxWidth={260}>
                <div data-testid={`map-popup-${s.id}`}>
                  <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-muted">
                    {STOP_KIND_LABELS[s.kind]}
                    {s.dayIndex !== null ? ` · Day ${s.dayIndex + 1}, ${formatDay(dayDate(startDate, s.dayIndex))}` : ' · Unscheduled'}
                  </p>
                  <p className="font-display text-lg font-semibold leading-tight">{s.title}</p>
                  {span && <p className="mt-1 text-xs font-semibold" style={{ color: dayColor(s.dayIndex) }}>{span}</p>}
                  {s.placeName && <p className="text-xs text-muted">{s.placeName}</p>}
                  {s.notes && <p className="mt-2 text-xs text-ink/80">{snippet(s.notes)}</p>}
                  <Link to="../itinerary" className="mt-3 inline-block text-xs font-bold text-accent hover:underline">
                    Open in itinerary →
                  </Link>
                </div>
              </Popup>
            </Marker>
          );
        })}
      </MapContainer>
      {tilesFailed && (
        <div role="status" className="pointer-events-none absolute bottom-8 left-3 z-[500] rounded-full border border-line bg-card/95 px-3 py-1.5 text-xs font-semibold text-muted shadow">
          Map tiles are unavailable. Pins and routes still work.
        </div>
      )}
    </div>
  );
}

/** Leaflet draws paths in SVG attributes; resolve a CSS variable to its value. */
function getCssVar(name: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || '#c8553d';
}
