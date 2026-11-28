-- Additive change. Existing rows remain global and unclassified.
ALTER TABLE onboarding_journeys ADD COLUMN venue_id INTEGER REFERENCES venues(id) ON DELETE SET NULL;
ALTER TABLE onboarding_journeys ADD COLUMN position TEXT;
ALTER TABLE courses ADD COLUMN venue_id INTEGER REFERENCES venues(id) ON DELETE SET NULL;
