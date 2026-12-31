CREATE TABLE IF NOT EXISTS daily_events (
  day TEXT NOT NULL,
  event TEXT NOT NULL,
  source TEXT NOT NULL,
  count INTEGER NOT NULL DEFAULT 1,
  PRIMARY KEY (day, event, source)
) WITHOUT ROWID;

-- Each attribute is counted separately. No per-visitor rows or combined profiles.
CREATE TABLE IF NOT EXISTS daily_views (
  day TEXT NOT NULL,
  dimension TEXT NOT NULL,
  label TEXT NOT NULL,
  count INTEGER NOT NULL DEFAULT 1,
  PRIMARY KEY (day, dimension, label)
) WITHOUT ROWID;
