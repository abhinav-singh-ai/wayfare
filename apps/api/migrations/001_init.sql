-- Wayfare base schema. Columns are camelCase so rows map straight to @wayfare/shared types.

CREATE TABLE users (
  id            TEXT PRIMARY KEY,
  email         TEXT NOT NULL UNIQUE,
  name          TEXT NOT NULL,
  passwordHash  TEXT NOT NULL,
  avatarColor   TEXT NOT NULL,
  createdAt     TEXT NOT NULL
);

CREATE TABLE sessions (
  token      TEXT PRIMARY KEY,
  userId     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expiresAt  TEXT NOT NULL,
  createdAt  TEXT NOT NULL
);

CREATE TABLE trips (
  id           TEXT PRIMARY KEY,
  name         TEXT NOT NULL,
  destination  TEXT NOT NULL,
  startDate    TEXT NOT NULL,
  endDate      TEXT NOT NULL,
  currency     TEXT NOT NULL,
  coverColor   TEXT NOT NULL,
  ownerId      TEXT NOT NULL REFERENCES users(id),
  createdAt    TEXT NOT NULL
);

CREATE TABLE tripMembers (
  tripId    TEXT NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
  userId    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role      TEXT NOT NULL CHECK (role IN ('owner', 'editor', 'viewer')),
  joinedAt  TEXT NOT NULL,
  PRIMARY KEY (tripId, userId)
);

CREATE TABLE invites (
  id          TEXT PRIMARY KEY,
  tripId      TEXT NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
  email       TEXT NOT NULL,
  role        TEXT NOT NULL CHECK (role IN ('editor', 'viewer')),
  token       TEXT NOT NULL UNIQUE,
  createdBy   TEXT NOT NULL REFERENCES users(id),
  createdAt   TEXT NOT NULL,
  acceptedAt  TEXT
);

CREATE TABLE stops (
  id                 TEXT PRIMARY KEY,
  tripId             TEXT NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
  dayIndex           INTEGER,
  position           INTEGER NOT NULL,
  title              TEXT NOT NULL,
  kind               TEXT NOT NULL,
  placeName          TEXT NOT NULL DEFAULT '',
  lat                REAL,
  lng                REAL,
  startTime          TEXT,
  durationMin        INTEGER,
  notes              TEXT NOT NULL DEFAULT '',
  costEstimateCents  INTEGER,
  createdBy          TEXT NOT NULL REFERENCES users(id),
  createdAt          TEXT NOT NULL
);
CREATE INDEX stopsByTrip ON stops (tripId, dayIndex, position);

CREATE TABLE expenses (
  id                   TEXT PRIMARY KEY,
  tripId               TEXT NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
  title                TEXT NOT NULL,
  amountCents          INTEGER NOT NULL,
  originalAmountCents  INTEGER NOT NULL,
  originalCurrency     TEXT NOT NULL,
  category             TEXT NOT NULL,
  paidBy               TEXT NOT NULL REFERENCES users(id),
  spentOn              TEXT NOT NULL,
  splitType            TEXT NOT NULL CHECK (splitType IN ('equal', 'custom')),
  createdBy            TEXT NOT NULL REFERENCES users(id),
  createdAt            TEXT NOT NULL
);
CREATE INDEX expensesByTrip ON expenses (tripId, spentOn);

CREATE TABLE expenseShares (
  expenseId   TEXT NOT NULL REFERENCES expenses(id) ON DELETE CASCADE,
  userId      TEXT NOT NULL REFERENCES users(id),
  shareCents  INTEGER NOT NULL,
  PRIMARY KEY (expenseId, userId)
);

CREATE TABLE settlements (
  id           TEXT PRIMARY KEY,
  tripId       TEXT NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
  fromUserId   TEXT NOT NULL REFERENCES users(id),
  toUserId     TEXT NOT NULL REFERENCES users(id),
  amountCents  INTEGER NOT NULL,
  createdAt    TEXT NOT NULL
);

CREATE TABLE packingItems (
  id          TEXT PRIMARY KEY,
  tripId      TEXT NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
  label       TEXT NOT NULL,
  category    TEXT NOT NULL,
  assigneeId  TEXT REFERENCES users(id) ON DELETE SET NULL,
  quantity    INTEGER NOT NULL DEFAULT 1,
  checked     INTEGER NOT NULL DEFAULT 0,
  position    INTEGER NOT NULL,
  createdAt   TEXT NOT NULL
);
CREATE INDEX packingByTrip ON packingItems (tripId, position);
