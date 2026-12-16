-- Trip templates: a reusable itinerary a user saved from one of their trips.
-- Templates are private to their owner and hold days by index, not dates.
CREATE TABLE templates (
  id            TEXT PRIMARY KEY,
  ownerId       TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name          TEXT NOT NULL,
  destination   TEXT NOT NULL,
  dayCount      INTEGER NOT NULL,
  currency      TEXT NOT NULL,
  coverColor    TEXT NOT NULL,
  sourceTripId  TEXT REFERENCES trips(id) ON DELETE SET NULL,
  createdAt     TEXT NOT NULL
);
CREATE INDEX templatesByOwner ON templates (ownerId, createdAt);

CREATE TABLE templateStops (
  id                 TEXT PRIMARY KEY,
  templateId         TEXT NOT NULL REFERENCES templates(id) ON DELETE CASCADE,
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
  costEstimateCents  INTEGER
);
CREATE INDEX templateStopsByTemplate ON templateStops (templateId, dayIndex, position);
