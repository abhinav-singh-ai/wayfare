// Entity types shared by the API and the web app.
// Dates are ISO `YYYY-MM-DD` strings, timestamps are ISO date-time strings,
// money is integer cents.

export type Role = 'owner' | 'editor' | 'viewer';

export interface User {
  id: string;
  email: string;
  name: string;
  avatarColor: string;
}

export interface Trip {
  id: string;
  name: string;
  destination: string;
  startDate: string;
  endDate: string;
  currency: CurrencyCode;
  coverColor: string;
  ownerId: string;
  createdAt: string;
}

export interface Member extends User {
  role: Role;
  joinedAt: string;
}

/** Returned by GET /api/trips (list) and GET /api/trips/:tripId. */
export interface TripWithMembers extends Trip {
  role: Role; // the current user's role on this trip
  members: Member[];
}

export type StopKind = 'sight' | 'food' | 'stay' | 'transport' | 'activity';

export interface Stop {
  id: string;
  tripId: string;
  dayIndex: number | null; // null = unscheduled
  position: number;
  title: string;
  kind: StopKind;
  placeName: string;
  lat: number | null;
  lng: number | null;
  startTime: string | null; // HH:MM
  durationMin: number | null;
  notes: string;
  costEstimateCents: number | null;
  createdBy: string;
  createdAt: string;
}

export type ExpenseCategory = 'food' | 'lodging' | 'transport' | 'activity' | 'shopping' | 'other';
export type SplitType = 'equal' | 'custom';

export interface ExpenseShare {
  userId: string;
  shareCents: number;
}

export interface Expense {
  id: string;
  tripId: string;
  title: string;
  amountCents: number; // in trip currency
  originalAmountCents: number; // as entered
  originalCurrency: CurrencyCode;
  category: ExpenseCategory;
  paidBy: string;
  spentOn: string;
  splitType: SplitType;
  shares: ExpenseShare[];
  createdBy: string;
  createdAt: string;
}

export interface Settlement {
  id: string;
  tripId: string;
  fromUserId: string;
  toUserId: string;
  amountCents: number;
  createdAt: string;
}

export interface Balance {
  userId: string;
  paidCents: number;
  owedCents: number;
  netCents: number; // positive = is owed money
}

export interface SuggestedTransfer {
  fromUserId: string;
  toUserId: string;
  amountCents: number;
}

export interface BalancesResponse {
  balances: Balance[];
  transfers: SuggestedTransfer[];
  settlements: Settlement[];
}

export type PackingCategory = 'documents' | 'clothing' | 'toiletries' | 'tech' | 'health' | 'gear' | 'other';

export interface PackingItem {
  id: string;
  tripId: string;
  label: string;
  category: PackingCategory;
  assigneeId: string | null; // null = shared
  quantity: number;
  checked: boolean;
  position: number;
  createdAt: string;
}

export interface Invite {
  id: string;
  tripId: string;
  email: string;
  role: Exclude<Role, 'owner'>;
  token: string;
  createdBy: string;
  createdAt: string;
  acceptedAt: string | null;
}

export interface InvitePreview {
  token: string;
  role: Exclude<Role, 'owner'>;
  email: string;
  acceptedAt: string | null;
  trip: Pick<Trip, 'id' | 'name' | 'destination' | 'startDate' | 'endDate' | 'coverColor'>;
  invitedBy: Pick<User, 'name'>;
}

export interface TripSummary {
  daysUntilStart: number; // negative once started
  durationDays: number;
  stopCount: number;
  unscheduledCount: number;
  totalSpentCents: number;
  packedCount: number;
  packingCount: number;
  nextStop: Stop | null;
  memberCount: number;
}

export type WeatherCondition = 'sunny' | 'partly-cloudy' | 'cloudy' | 'rain' | 'storm' | 'snow' | 'fog';

export interface WeatherDay {
  date: string;
  condition: WeatherCondition;
  highC: number;
  lowC: number;
  precipitationPct: number;
}

export interface WeatherResponse {
  source: 'mock' | 'live';
  days: WeatherDay[];
}

export interface ApiErrorBody {
  error: { code: string; message: string; details?: unknown };
}

export type CurrencyCode = 'EUR' | 'USD' | 'GBP' | 'JPY' | 'INR' | 'AUD' | 'CAD' | 'CHF' | 'MXN' | 'THB';

/** Who is looking at a trip right now (live presence). */
export type PresenceUser = Pick<User, 'id' | 'name' | 'avatarColor'>;

/** Messages the server pushes over `/api/presence?tripId=…`. */
export type PresenceMessage =
  | { type: 'snapshot'; users: PresenceUser[] }
  | { type: 'join'; user: PresenceUser }
  | { type: 'leave'; user: PresenceUser };
