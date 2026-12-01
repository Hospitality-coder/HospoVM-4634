-- Reversible visibility and planning layout; no existing course or shift rows change.
CREATE TABLE IF NOT EXISTS hidden_courses (
  course_id INTEGER PRIMARY KEY REFERENCES courses(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS roster_lane_layouts (
  venue_id INTEGER NOT NULL REFERENCES venues(id) ON DELETE CASCADE,
  week_start TEXT NOT NULL,
  staff_order TEXT NOT NULL,
  hidden_staff TEXT NOT NULL,
  PRIMARY KEY (venue_id, week_start)
);
