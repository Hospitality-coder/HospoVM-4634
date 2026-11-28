-- Run once after venue-categories.sql. No existing assignments or steps are removed.
ALTER TABLE onboarding_journeys ADD COLUMN stage_order INTEGER NOT NULL DEFAULT 1;
WITH ranked AS (
  SELECT id, ROW_NUMBER() OVER (PARTITION BY venue_id, position ORDER BY active DESC, id) AS stage
  FROM onboarding_journeys
)
-- Keep one start per existing tag pair without guessing which other templates are career stages.
UPDATE onboarding_journeys SET stage_order = CASE
  WHEN (SELECT stage FROM ranked WHERE ranked.id = onboarding_journeys.id) = 1 AND active = 1 THEN 1
  ELSE 0
END;
ALTER TABLE onboarding_assignments ADD COLUMN is_onboarding INTEGER NOT NULL DEFAULT 1;
ALTER TABLE onboarding_assignments ADD COLUMN stage_order INTEGER NOT NULL DEFAULT 1;
CREATE TABLE onboarding_history (
  user_id TEXT NOT NULL REFERENCES user(id) ON DELETE CASCADE,
  journey_id INTEGER NOT NULL REFERENCES onboarding_journeys(id) ON DELETE RESTRICT,
  is_onboarding INTEGER NOT NULL,
  stage_order INTEGER NOT NULL,
  approved_by TEXT,
  approved_at INTEGER,
  note TEXT,
  started_at INTEGER,
  PRIMARY KEY(user_id, journey_id)
);
CREATE INDEX onboarding_history_journey_idx ON onboarding_history(journey_id);
