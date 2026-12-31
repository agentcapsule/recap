-- Beijing time. Remember the first event even after detailed counters expire.
CREATE TABLE IF NOT EXISTS traffic_start (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  minute TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS minute_views (
  minute TEXT PRIMARY KEY,
  count INTEGER NOT NULL DEFAULT 1
) WITHOUT ROWID;

CREATE TABLE IF NOT EXISTS hourly_events (
  hour TEXT NOT NULL,
  event TEXT NOT NULL,
  source TEXT NOT NULL,
  count INTEGER NOT NULL DEFAULT 1,
  PRIMARY KEY (hour, event, source)
) WITHOUT ROWID;
