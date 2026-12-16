import { fileURLToPath } from 'node:url';
import type { StopKind } from '@wayfare/shared';
import { defaultDbPath, openDb, tx, type Db } from './index';

/**
 * Generates a deterministic catalogue of plausible places for the "Search places" picker.
 * Real cities and coordinates, jittered around the centre; names are built from per-kind templates.
 * Run with `pnpm db:seed-places` (after `pnpm db:migrate`). Safe to re-run: it replaces the table contents.
 */

export const PLACE_COUNT = 10_000;
const SEED = 20260615;

interface City {
  city: string;
  country: string;
  lat: number;
  lng: number;
}

const CITIES: City[] = [
  { city: 'Lisbon', country: 'Portugal', lat: 38.7223, lng: -9.1393 },
  { city: 'Porto', country: 'Portugal', lat: 41.1579, lng: -8.6291 },
  { city: 'Faro', country: 'Portugal', lat: 37.0194, lng: -7.9304 },
  { city: 'Madrid', country: 'Spain', lat: 40.4168, lng: -3.7038 },
  { city: 'Barcelona', country: 'Spain', lat: 41.3874, lng: 2.1686 },
  { city: 'Seville', country: 'Spain', lat: 37.3891, lng: -5.9845 },
  { city: 'Valencia', country: 'Spain', lat: 39.4699, lng: -0.3763 },
  { city: 'Paris', country: 'France', lat: 48.8566, lng: 2.3522 },
  { city: 'Lyon', country: 'France', lat: 45.764, lng: 4.8357 },
  { city: 'Marseille', country: 'France', lat: 43.2965, lng: 5.3698 },
  { city: 'Nice', country: 'France', lat: 43.7102, lng: 7.262 },
  { city: 'Rome', country: 'Italy', lat: 41.9028, lng: 12.4964 },
  { city: 'Florence', country: 'Italy', lat: 43.7696, lng: 11.2558 },
  { city: 'Venice', country: 'Italy', lat: 45.4408, lng: 12.3155 },
  { city: 'Milan', country: 'Italy', lat: 45.4642, lng: 9.19 },
  { city: 'Naples', country: 'Italy', lat: 40.8518, lng: 14.2681 },
  { city: 'Berlin', country: 'Germany', lat: 52.52, lng: 13.405 },
  { city: 'Munich', country: 'Germany', lat: 48.1351, lng: 11.582 },
  { city: 'Hamburg', country: 'Germany', lat: 53.5511, lng: 9.9937 },
  { city: 'Amsterdam', country: 'Netherlands', lat: 52.3676, lng: 4.9041 },
  { city: 'Brussels', country: 'Belgium', lat: 50.8503, lng: 4.3517 },
  { city: 'Vienna', country: 'Austria', lat: 48.2082, lng: 16.3738 },
  { city: 'Prague', country: 'Czechia', lat: 50.0755, lng: 14.4378 },
  { city: 'Budapest', country: 'Hungary', lat: 47.4979, lng: 19.0402 },
  { city: 'Krakow', country: 'Poland', lat: 50.0647, lng: 19.945 },
  { city: 'Copenhagen', country: 'Denmark', lat: 55.6761, lng: 12.5683 },
  { city: 'Stockholm', country: 'Sweden', lat: 59.3293, lng: 18.0686 },
  { city: 'Oslo', country: 'Norway', lat: 59.9139, lng: 10.7522 },
  { city: 'Helsinki', country: 'Finland', lat: 60.1699, lng: 24.9384 },
  { city: 'Reykjavik', country: 'Iceland', lat: 64.1466, lng: -21.9426 },
  { city: 'Dublin', country: 'Ireland', lat: 53.3498, lng: -6.2603 },
  { city: 'Edinburgh', country: 'United Kingdom', lat: 55.9533, lng: -3.1883 },
  { city: 'London', country: 'United Kingdom', lat: 51.5074, lng: -0.1278 },
  { city: 'Zurich', country: 'Switzerland', lat: 47.3769, lng: 8.5417 },
  { city: 'Athens', country: 'Greece', lat: 37.9838, lng: 23.7275 },
  { city: 'Istanbul', country: 'Turkey', lat: 41.0082, lng: 28.9784 },
  { city: 'Dubrovnik', country: 'Croatia', lat: 42.6507, lng: 18.0944 },
  { city: 'Marrakech', country: 'Morocco', lat: 31.6295, lng: -7.9811 },
  { city: 'Cairo', country: 'Egypt', lat: 30.0444, lng: 31.2357 },
  { city: 'Cape Town', country: 'South Africa', lat: -33.9249, lng: 18.4241 },
  { city: 'Nairobi', country: 'Kenya', lat: -1.2921, lng: 36.8219 },
  { city: 'Tokyo', country: 'Japan', lat: 35.6762, lng: 139.6503 },
  { city: 'Kyoto', country: 'Japan', lat: 35.0116, lng: 135.7681 },
  { city: 'Osaka', country: 'Japan', lat: 34.6937, lng: 135.5023 },
  { city: 'Seoul', country: 'South Korea', lat: 37.5665, lng: 126.978 },
  { city: 'Bangkok', country: 'Thailand', lat: 13.7563, lng: 100.5018 },
  { city: 'Hanoi', country: 'Vietnam', lat: 21.0285, lng: 105.8542 },
  { city: 'Singapore', country: 'Singapore', lat: 1.3521, lng: 103.8198 },
  { city: 'Bali', country: 'Indonesia', lat: -8.4095, lng: 115.1889 },
  { city: 'Sydney', country: 'Australia', lat: -33.8688, lng: 151.2093 },
  { city: 'Melbourne', country: 'Australia', lat: -37.8136, lng: 144.9631 },
  { city: 'Auckland', country: 'New Zealand', lat: -36.8509, lng: 174.7645 },
  { city: 'New York', country: 'United States', lat: 40.7128, lng: -74.006 },
  { city: 'San Francisco', country: 'United States', lat: 37.7749, lng: -122.4194 },
  { city: 'Mexico City', country: 'Mexico', lat: 19.4326, lng: -99.1332 },
  { city: 'Buenos Aires', country: 'Argentina', lat: -34.6037, lng: -58.3816 },
  { city: 'Rio de Janeiro', country: 'Brazil', lat: -22.9068, lng: -43.1729 },
];

const ADJECTIVES = ['Old', 'Royal', 'Golden', 'Blue', 'Hidden', 'Grand', 'Little', 'Green', 'Riverside', 'Sunny', 'Quiet', 'Central', 'Northern', 'Harbour', 'Maple', 'Silver', 'Corner', 'Lantern', 'Garden', 'Hilltop'];
const SAINTS = ['Anne', 'Catherine', 'Francis', 'George', 'Helena', 'James', 'Lucia', 'Martin', 'Nicholas', 'Peter', 'Teresa', 'Vincent'];
const SURNAMES = ['Alves', 'Bianchi', 'Costa', 'Dubois', 'Esposito', 'Fischer', 'Garcia', 'Horvat', 'Ito', 'Jensen', 'Kowalski', 'Lindqvist', 'Moreau', 'Novak', 'Okafor', 'Petrov', 'Quinn', 'Rossi', 'Silva', 'Tanaka'];

const DISTRICTS = ['Old Quarter', 'Harbour Side', 'Hillside', 'Market Square', 'Station Quarter', 'University District', 'East End', 'Riverfront', 'North Gate', 'West Bank', 'Botanic Quarter', 'Artisans Row'];

interface Template {
  kind: StopKind;
  /** Pools of words; `{C}` is the city, `{A}` an adjective, `{S}` a saint, `{N}` a surname. */
  names: string[];
}

const TEMPLATES: Template[] = [
  {
    kind: 'sight',
    names: ['{C} Cathedral of St. {S}', 'Castle {N}, {C}', '{A} {N} Bridge', 'St. {S} Church', 'Museum of {A} Art, {C}', '{N} Gallery', 'Plaza {A} {N}', '{A} Viewpoint of {S}', '{C} {A} Botanical Garden', 'Monument to {N}', 'Old Town of {C}: {A} Gate', '{A} Fountain of {S}', '{N} House Museum', 'Palace of {N} and {N}'],
  },
  {
    kind: 'food',
    names: ['Café {A} {N}', '{N} Bakery', 'Restaurant {N} & {N}', '{A} {S} Tavern', 'Trattoria {N}', '{C} Central Market, {A} Hall', 'Taberna {A} {N}', 'Bistro {S}', '{A} Noodle Bar', 'Casa {N}', '{A} Wine Cellar', 'Pastelaria {A} {S}', '{N} Kitchen', 'Street Food Hall {A}, {C}'],
  },
  {
    kind: 'stay',
    names: ['Hotel {A} {N}', '{C} Boutique Inn {A}', '{N} Guesthouse', 'Hostel {A} {S}', 'Pension {S}', 'Apartments {C} {A}', '{A} Palace Hotel {N}', 'Residence {N}', '{C} Riverside Lodge {S}', 'Casa {S} {N}'],
  },
  {
    kind: 'transport',
    names: ['{C} {A} Station', '{A} Metro Station {S}', '{C} Ferry Terminal {A}', 'Tram Stop {A} {N}', '{N} Bus Terminal', '{C} Cable Car {A} Line', 'Bike Share {A} {S}', '{C} {N} Interchange'],
  },
  {
    kind: 'activity',
    names: ['{C} Walking Tour: {A} {S}', '{A} Cooking Class with {N}', '{N} Pottery Studio', '{C} River Cruise {A}', '{A} Surf School {S}', '{C} Food Tour by {N}', '{A} Park Bike Rental', '{N} Dance Hall', '{C} Rooftop Sunset {A}', 'Hot Springs {A} {S}', '{C} Night Market {A}', '{A} Kayak Club {N}'],
  },
];

// Sights and food dominate real catalogues.
const KIND_WEIGHTS = [0.3, 0.3, 0.12, 0.1, 0.18];
// Bigger, more popular cities get more entries.
const MAJOR = new Set(['Lisbon', 'Porto', 'Paris', 'Rome', 'Barcelona', 'London', 'Tokyo', 'New York', 'Berlin', 'Madrid']);

/** mulberry32: tiny seeded PRNG, so the same seed gives the same places on every machine. */
export function makeRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface GeneratedPlace {
  id: string;
  name: string;
  city: string;
  country: string;
  lat: number;
  lng: number;
  kind: StopKind;
}

/** Pure generator; the same `count` and `seed` always give the same list. */
export function generatePlaces(count: number = PLACE_COUNT, seed: number = SEED): GeneratedPlace[] {
  const rnd = makeRng(seed);
  const pick = <T>(xs: readonly T[]): T => xs[Math.floor(rnd() * xs.length)]!;
  const cityPool = CITIES.flatMap((c) => Array<City>(MAJOR.has(c.city) ? 4 : 1).fill(c));
  const places: GeneratedPlace[] = [];
  const used = new Set<string>();
  for (let i = 0; i < count; i++) {
    const c = pick(cityPool);
    let roll = rnd();
    let t = TEMPLATES[TEMPLATES.length - 1]!;
    for (let k = 0; k < TEMPLATES.length; k++) {
      roll -= KIND_WEIGHTS[k]!;
      if (roll < 0) {
        t = TEMPLATES[k]!;
        break;
      }
    }
    let name = pick(t.names)
      .replace(/\{C\}/g, c.city)
      .replace(/\{A\}/g, () => pick(ADJECTIVES))
      .replace(/\{S\}/g, () => pick(SAINTS))
      .replace(/\{N\}/g, () => pick(SURNAMES));
    // Keep names unique within a city: add a district, then a number if that is taken too.
    if (used.has(`${c.city}|${name}`)) name = `${name}, ${pick(DISTRICTS)}`;
    for (let n = 2; used.has(`${c.city}|${name}`); n++) name = `${name.replace(/ \d+$/, '')} ${n}`;
    used.add(`${c.city}|${name}`);
    // ~±0.06° (roughly 6 km) around the city centre, slightly wider east-west at high latitudes.
    const jitterLat = (rnd() - 0.5) * 0.12;
    const jitterLng = ((rnd() - 0.5) * 0.12) / Math.max(0.3, Math.cos((c.lat * Math.PI) / 180));
    places.push({
      id: `plc_${String(i + 1).padStart(5, '0')}`,
      name,
      city: c.city,
      country: c.country,
      lat: Math.round((c.lat + jitterLat) * 1e5) / 1e5,
      lng: Math.round((c.lng + jitterLng) * 1e5) / 1e5,
      kind: t.kind,
    });
  }
  return places;
}

/** Replace the contents of `places` with a freshly generated catalogue. Returns how many rows were written. */
export function seedPlaces(db: Db, count: number = PLACE_COUNT): number {
  const places = generatePlaces(count);
  tx(db, () => {
    db.exec('DELETE FROM places');
    const ins = db.prepare('INSERT INTO places (id, name, city, country, lat, lng, kind) VALUES (?, ?, ?, ?, ?, ?, ?)');
    for (const p of places) ins.run(p.id, p.name, p.city, p.country, p.lat, p.lng, p.kind);
  });
  return places.length;
}

// Run as a script: `node --import tsx src/db/seed-places.ts`.
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const db = openDb(defaultDbPath());
  const hasTable = db.prepare("SELECT 1 AS ok FROM sqlite_master WHERE type = 'table' AND name = 'places'").get();
  if (!hasTable) {
    console.error('The places table does not exist yet. Run `pnpm db:migrate` first.');
    process.exit(1);
  }
  const n = seedPlaces(db);
  console.log(`Seeded ${n} places.`);
}
