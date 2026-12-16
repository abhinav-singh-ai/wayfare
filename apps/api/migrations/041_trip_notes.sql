-- Free-form notes shown on the trip overview; editors and owners can change them.
ALTER TABLE trips ADD COLUMN notes TEXT NOT NULL DEFAULT '';
