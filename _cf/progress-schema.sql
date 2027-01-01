-- D1 database "study-decks-progress" (private Study Decks). Run once on a fresh database.
CREATE TABLE IF NOT EXISTS progress (k TEXT PRIMARY KEY, rev INTEGER NOT NULL, v TEXT NOT NULL, updated INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS progress_history (id INTEGER PRIMARY KEY AUTOINCREMENT, k TEXT NOT NULL, v TEXT NOT NULL, at INTEGER NOT NULL, why TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS progress_history_k ON progress_history(k, id);
