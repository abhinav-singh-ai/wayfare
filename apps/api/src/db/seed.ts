import { addDays, convertCents, splitEqually, todayIso, type CurrencyCode, type ExpenseCategory, type PackingCategory, type Role, type StopKind } from '@wayfare/shared';
import { hashPassword } from '../lib/auth';
import { newId, nowIso, tx, type Db } from './index';

// Demo data. Dates are relative to today so countdowns always make sense.
// Stable ids for users and trips make tests and deep links predictable.

export const DEMO_PASSWORD = 'wayfare123';

export const DEMO_USERS = {
  maya: { id: 'usr_maya', email: 'maya@wayfare.dev', name: 'Maya Chen', avatarColor: '#C8553D' },
  leo: { id: 'usr_leo', email: 'leo@wayfare.dev', name: 'Leo Okafor', avatarColor: '#2D5D7B' },
  priya: { id: 'usr_priya', email: 'priya@wayfare.dev', name: 'Priya Raman', avatarColor: '#2F6B4F' },
  sam: { id: 'usr_sam', email: 'sam@wayfare.dev', name: 'Sam Duarte', avatarColor: '#6D597A' },
} as const;

type UserKey = keyof typeof DEMO_USERS;

export const DEMO_TRIPS = { lisbon: 'trp_lisbon', kyoto: 'trp_kyoto', bigsur: 'trp_bigsur' } as const;

type StopSeed = [day: number | null, title: string, kind: StopKind, place: string, lat: number, lng: number, time: string | null, mins: number | null, notes?: string, costCents?: number];
type ExpenseSeed = {
  title: string;
  cents: number;
  currency?: CurrencyCode;
  category: ExpenseCategory;
  paidBy: UserKey;
  day: number;
  split: UserKey[] | Partial<Record<UserKey, number>>;
};
type PackingSeed = [label: string, category: PackingCategory, assignee: UserKey | null, qty: number, checked: boolean];

interface TripSeed {
  id: string;
  name: string;
  destination: string;
  startOffset: number;
  days: number;
  currency: CurrencyCode;
  coverColor: string;
  members: [UserKey, Role][];
  stops: StopSeed[];
  expenses: ExpenseSeed[];
  settlements?: [from: UserKey, to: UserKey, cents: number][];
  packing: PackingSeed[];
  invites?: [email: string, role: 'editor' | 'viewer'][];
}

const TRIPS: TripSeed[] = [
  {
    id: DEMO_TRIPS.lisbon,
    name: 'Lisbon & Porto',
    destination: 'Portugal',
    startOffset: 21,
    days: 5,
    currency: 'EUR',
    coverColor: '#C8553D',
    members: [
      ['maya', 'owner'],
      ['leo', 'editor'],
      ['priya', 'editor'],
      ['sam', 'viewer'],
    ],
    stops: [
      [0, 'Check in at Casa do Alfama', 'stay', 'Rua de São Miguel, Alfama', 38.7114, -9.13, '15:00', 30, 'Keys in the lockbox, code sent by host the day before.'],
      [0, 'Sunset at Miradouro de Santa Luzia', 'sight', 'Largo Santa Luzia', 38.7118, -9.1302, '17:30', 60],
      [0, 'Dinner at Taberna da Rua das Flores', 'food', 'Rua das Flores 103', 38.7106, -9.1434, '20:00', 120, 'No reservations — get there early.', 14000],
      [1, 'Pastéis de Belém', 'food', 'Rua de Belém 84', 38.6975, -9.2032, '09:00', 45, undefined, 2000],
      [1, 'Jerónimos Monastery', 'sight', 'Praça do Império', 38.6979, -9.2068, '10:00', 120, 'Book tickets online to skip the queue.', 4800],
      [1, 'Ride Tram 28', 'transport', 'Martim Moniz', 38.7163, -9.136, '14:00', 60],
      [1, 'LX Factory', 'activity', 'Rua Rodrigues de Faria 103', 38.7033, -9.1789, '17:00', 150],
      [2, 'Train to Sintra', 'transport', 'Rossio station', 38.7143, -9.1409, '08:30', 40, undefined, 1800],
      [2, 'Pena Palace', 'sight', 'Estrada da Pena, Sintra', 38.7876, -9.3906, '10:30', 180, undefined, 8000],
      [2, 'Quinta da Regaleira', 'sight', 'R. Barbosa du Bocage 5, Sintra', 38.7963, -9.3961, '14:30', 120],
      [3, 'Train to Porto', 'transport', 'Santa Apolónia', 38.714, -9.1225, '09:00', 180, 'Alfa Pendular, coach 4.', 9640],
      [3, 'Livraria Lello', 'sight', 'Rua das Carmelitas 144, Porto', 41.1469, -8.6149, '14:00', 45],
      [3, 'Ribeira riverside', 'sight', 'Cais da Ribeira, Porto', 41.1407, -8.6131, '17:00', 90],
      [3, 'Francesinha at Café Santiago', 'food', 'R. de Passos Manuel 226, Porto', 41.1468, -8.607, '20:00', 90],
      [4, "Port tasting at Graham's", 'activity', 'R. do Agro 141, Vila Nova de Gaia', 41.134, -8.615, '11:00', 90, undefined, 8000],
      [4, 'Walk the Dom Luís I Bridge', 'sight', 'Ponte Luís I, Porto', 41.1399, -8.6094, '15:00', 45],
      [null, 'Time Out Market', 'food', 'Av. 24 de Julho 49', 38.7069, -9.1459, null, null],
      [null, 'Oceanário de Lisboa', 'sight', 'Esplanada Dom Carlos I', 38.7635, -9.0938, null, 150, 'Maybe if it rains.'],
      [null, 'Fado night in Alfama', 'activity', 'Alfama', 38.7116, -9.129, null, null],
    ],
    expenses: [
      { title: 'Apartment in Alfama (3 nights)', cents: 64000, category: 'lodging', paidBy: 'maya', day: -10, split: ['maya', 'leo', 'priya', 'sam'] },
      { title: 'Lounge passes at Gatwick', cents: 4500, currency: 'GBP', category: 'transport', paidBy: 'leo', day: 0, split: ['leo', 'maya'] },
      { title: 'Groceries for the apartment', cents: 3720, category: 'food', paidBy: 'maya', day: 0, split: ['maya', 'leo', 'priya', 'sam'] },
      { title: 'Dinner at Taberna', cents: 14275, category: 'food', paidBy: 'sam', day: 0, split: ['maya', 'leo', 'priya', 'sam'] },
      { title: 'Pastéis de Belém', cents: 1860, category: 'food', paidBy: 'priya', day: 1, split: ['maya', 'leo', 'priya', 'sam'] },
      { title: 'Jerónimos tickets', cents: 4800, category: 'activity', paidBy: 'priya', day: 1, split: ['maya', 'leo', 'priya', 'sam'] },
      { title: 'Sintra palace tickets', cents: 8000, category: 'activity', paidBy: 'maya', day: 2, split: { maya: 3000, leo: 3000, sam: 2000 } },
      { title: 'Train to Porto', cents: 9640, category: 'transport', paidBy: 'leo', day: 3, split: ['maya', 'leo', 'priya', 'sam'] },
      { title: 'Cork souvenirs', cents: 2450, category: 'shopping', paidBy: 'priya', day: 3, split: ['priya'] },
    ],
    settlements: [['leo', 'maya', 5000]],
    packing: [
      ['Universal travel adapter', 'tech', null, 2, true],
      ['First aid kit', 'health', null, 1, false],
      ['Portable speaker', 'tech', null, 1, false],
      ['Sunscreen SPF 50', 'toiletries', null, 2, false],
      ['Passport', 'documents', 'maya', 1, true],
      ['Rain jacket', 'clothing', 'maya', 1, false],
      ['Walking shoes', 'clothing', 'maya', 1, true],
      ['Passport', 'documents', 'leo', 1, false],
      ['Camera + charger', 'tech', 'leo', 1, true],
      ['Swimsuit', 'clothing', 'leo', 1, false],
      ['Passport', 'documents', 'priya', 1, true],
      ['Sunglasses', 'other', 'priya', 1, false],
      ['Passport', 'documents', 'sam', 1, false],
      ['Portuguese phrasebook', 'other', 'sam', 1, false],
      ['Power bank', 'tech', 'sam', 1, false],
    ],
    invites: [['jules@wayfare.dev', 'viewer']],
  },
  {
    id: DEMO_TRIPS.kyoto,
    name: 'Kyoto in autumn',
    destination: 'Kyoto, Japan',
    startOffset: 75,
    days: 7,
    currency: 'JPY',
    coverColor: '#B5838D',
    members: [
      ['maya', 'owner'],
      ['leo', 'editor'],
      ['priya', 'viewer'],
    ],
    stops: [
      [0, 'Check in at Ryokan Sawaya', 'stay', 'Higashiyama', 34.9985, 135.7806, '16:00', 30],
      [1, 'Fushimi Inari at dawn', 'sight', 'Fushimi Inari Taisha', 34.9671, 135.7727, '06:30', 180, 'Go before the crowds.'],
      [1, 'Nishiki Market lunch', 'food', 'Nishiki Market', 35.005, 135.765, '12:30', 90],
      [2, 'Arashiyama Bamboo Grove', 'sight', 'Arashiyama', 35.017, 135.6713, '08:00', 90],
      [2, 'Tenryū-ji gardens', 'sight', 'Arashiyama', 35.0158, 135.6737, '10:00', 60, undefined, 500],
      [3, 'Kinkaku-ji', 'sight', 'Kinkakuji-cho', 35.0394, 135.7292, '09:00', 60, undefined, 500],
      [null, 'Gion evening walk', 'activity', 'Gion', 35.0037, 135.7788, null, 90],
      [null, 'Tea ceremony', 'activity', 'Camellia Garden', 34.9956, 135.7814, null, 60],
    ],
    expenses: [{ title: 'Ryokan deposit', cents: 45000, category: 'lodging', paidBy: 'maya', day: -60, split: ['maya', 'leo', 'priya'] }],
    packing: [
      ['JR Pass voucher', 'documents', null, 1, false],
      ['Warm layers', 'clothing', 'maya', 2, false],
      ['Pocket wifi', 'tech', 'leo', 1, false],
    ],
  },
  {
    id: DEMO_TRIPS.bigsur,
    name: 'Big Sur road trip',
    destination: 'California, USA',
    startOffset: -40,
    days: 4,
    currency: 'USD',
    coverColor: '#2D5D7B',
    members: [
      ['leo', 'owner'],
      ['maya', 'viewer'],
      ['sam', 'editor'],
    ],
    stops: [
      [0, 'Bixby Creek Bridge', 'sight', 'Highway 1', 36.3715, -121.9017, '11:00', 30],
      [1, 'McWay Falls', 'sight', 'Julia Pfeiffer Burns State Park', 36.1578, -121.672, '10:00', 60],
      [1, 'Lunch at Nepenthe', 'food', '48510 CA-1', 36.2228, -121.759, '13:00', 90],
      [2, 'Pfeiffer Beach', 'sight', 'Sycamore Canyon Rd', 36.2381, -121.8162, '16:00', 120, 'Purple sand at sunset.'],
    ],
    expenses: [
      { title: 'Gas', cents: 6840, category: 'transport', paidBy: 'leo', day: 0, split: ['leo', 'maya', 'sam'] },
      { title: 'Campsite', cents: 3500, category: 'lodging', paidBy: 'sam', day: 1, split: ['leo', 'maya', 'sam'] },
      { title: 'Lunch at Nepenthe', cents: 11200, category: 'food', paidBy: 'leo', day: 1, split: ['leo', 'maya', 'sam'] },
    ],
    packing: [
      ['Tent', 'gear', 'leo', 1, true],
      ['Headlamps', 'gear', null, 3, true],
    ],
  },
];

export function seed(db: Db): Record<string, number> {
  const counts = { users: 0, trips: 0, stops: 0, expenses: 0, packingItems: 0 };
  const today = todayIso();
  const createdAt = nowIso();
  const passwordHash = hashPassword(DEMO_PASSWORD);
  const uid = (k: UserKey) => DEMO_USERS[k].id;

  tx(db, () => {
    for (const u of Object.values(DEMO_USERS)) {
      db.prepare('INSERT INTO users (id, email, name, passwordHash, avatarColor, createdAt) VALUES (?, ?, ?, ?, ?, ?)').run(
        u.id,
        u.email,
        u.name,
        passwordHash,
        u.avatarColor,
        createdAt,
      );
      counts.users++;
    }

    for (const t of TRIPS) {
      const startDate = addDays(today, t.startOffset);
      const endDate = addDays(startDate, t.days - 1);
      const owner = t.members.find(([, r]) => r === 'owner')![0];
      db.prepare(
        'INSERT INTO trips (id, name, destination, startDate, endDate, currency, coverColor, ownerId, createdAt) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      ).run(t.id, t.name, t.destination, startDate, endDate, t.currency, t.coverColor, uid(owner), createdAt);
      counts.trips++;

      for (const [k, role] of t.members) {
        db.prepare('INSERT INTO tripMembers (tripId, userId, role, joinedAt) VALUES (?, ?, ?, ?)').run(t.id, uid(k), role, createdAt);
      }

      const positions = new Map<number | null, number>();
      for (const [day, title, kind, place, lat, lng, time, mins, notes, cost] of t.stops) {
        const position = positions.get(day) ?? 0;
        positions.set(day, position + 1);
        db.prepare(
          `INSERT INTO stops (id, tripId, dayIndex, position, title, kind, placeName, lat, lng, startTime, durationMin, notes, costEstimateCents, createdBy, createdAt)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        ).run(newId('stp'), t.id, day, position, title, kind, place, lat, lng, time, mins, notes ?? '', cost ?? null, uid(owner), createdAt);
        counts.stops++;
      }

      for (const e of t.expenses) {
        const originalCurrency = e.currency ?? t.currency;
        const amountCents = convertCents(e.cents, originalCurrency, t.currency);
        const id = newId('exp');
        const isCustom = !Array.isArray(e.split);
        db.prepare(
          `INSERT INTO expenses (id, tripId, title, amountCents, originalAmountCents, originalCurrency, category, paidBy, spentOn, splitType, createdBy, createdAt)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        ).run(id, t.id, e.title, amountCents, e.cents, originalCurrency, e.category, uid(e.paidBy), addDays(startDate, e.day), isCustom ? 'custom' : 'equal', uid(e.paidBy), createdAt);
        const shares: [UserKey, number][] = Array.isArray(e.split)
          ? (() => {
              const parts = splitEqually(amountCents, e.split.length);
              return e.split.map((k, i) => [k, parts[i]!] as [UserKey, number]);
            })()
          : (Object.entries(e.split) as [UserKey, number][]).map(([k, v]) => [k, convertCents(v, originalCurrency, t.currency)]);
        for (const [k, share] of shares) {
          db.prepare('INSERT INTO expenseShares (expenseId, userId, shareCents) VALUES (?, ?, ?)').run(id, uid(k), share);
        }
        counts.expenses++;
      }

      for (const [from, to, cents] of t.settlements ?? []) {
        db.prepare('INSERT INTO settlements (id, tripId, fromUserId, toUserId, amountCents, createdAt) VALUES (?, ?, ?, ?, ?, ?)').run(
          newId('stl'),
          t.id,
          uid(from),
          uid(to),
          cents,
          createdAt,
        );
      }

      t.packing.forEach(([label, category, assignee, qty, checked], i) => {
        db.prepare(
          'INSERT INTO packingItems (id, tripId, label, category, assigneeId, quantity, checked, position, createdAt) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
        ).run(newId('pck'), t.id, label, category, assignee ? uid(assignee) : null, qty, checked ? 1 : 0, i, createdAt);
        counts.packingItems++;
      });

      for (const [email, role] of t.invites ?? []) {
        db.prepare('INSERT INTO invites (id, tripId, email, role, token, createdBy, createdAt) VALUES (?, ?, ?, ?, ?, ?, ?)').run(
          newId('inv'),
          t.id,
          email,
          role,
          newId('tok', 16),
          uid(owner),
          createdAt,
        );
      }
    }
  });

  return counts;
}
