-- Searchable places for the itinerary "Add stop" picker. Filled by `pnpm db:seed-places`.
CREATE TABLE places (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  city TEXT NOT NULL,
  country TEXT NOT NULL,
  lat REAL NOT NULL,
  lng REAL NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('sight', 'food', 'stay', 'transport', 'activity'))
);

-- NOCASE so LIKE 'abc%' prefix searches can use the indexes.
CREATE INDEX placesByName ON places (name COLLATE NOCASE);
CREATE INDEX placesByCity ON places (city COLLATE NOCASE, name COLLATE NOCASE);
