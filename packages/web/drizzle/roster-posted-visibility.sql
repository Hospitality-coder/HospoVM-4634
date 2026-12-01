-- Existing rosters keep their current visibility until a manager publishes.
CREATE TABLE IF NOT EXISTS roster_posted_visibility (
  venue_id INTEGER NOT NULL REFERENCES venues(id) ON DELETE CASCADE,
  week_start TEXT NOT NULL,
  hidden_staff TEXT NOT NULL,
  PRIMARY KEY (venue_id, week_start)
);
