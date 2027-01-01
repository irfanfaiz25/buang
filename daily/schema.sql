-- Scores of the daily challenge. Separate from the visitor numbers, so trouble with one never touches the other.
-- Every written row counts towards the free daily allowance, also rows of an index. See daily/README.md.

CREATE TABLE IF NOT EXISTS scores (
  day TEXT NOT NULL,
  -- Random, made for one device and one day.
  id TEXT NOT NULL,
  name TEXT NOT NULL,
  score INTEGER NOT NULL,
  -- When this score was reached (seconds). The earlier one wins a tie.
  at INTEGER NOT NULL,
  -- The throws of the round, to play it again and check the score. See src/game/log-code.ts.
  throws TEXT NOT NULL,
  PRIMARY KEY (day, id)
) WITHOUT ROWID;

CREATE INDEX IF NOT EXISTS ranking ON scores (day, score DESC, at);

-- How many players have a score in each step of 100 points, so a place never needs all scores.
CREATE TABLE IF NOT EXISTS steps (
  day TEXT NOT NULL,
  step INTEGER NOT NULL,
  players INTEGER NOT NULL,
  PRIMARY KEY (day, step)
) WITHOUT ROWID;

-- Scores received per day, to stop before the allowance is gone.
CREATE TABLE IF NOT EXISTS days (
  day TEXT PRIMARY KEY,
  received INTEGER NOT NULL
) WITHOUT ROWID;

CREATE TRIGGER IF NOT EXISTS score_added AFTER INSERT ON scores
BEGIN
  INSERT INTO steps (day, step, players) VALUES (NEW.day, NEW.score / 100, 1)
  ON CONFLICT (day, step) DO UPDATE SET players = players + 1;
END;

CREATE TRIGGER IF NOT EXISTS score_improved AFTER UPDATE OF score ON scores WHEN NEW.score / 100 <> OLD.score / 100
BEGIN
  UPDATE steps SET players = players - 1 WHERE day = OLD.day AND step = OLD.score / 100;
  INSERT INTO steps (day, step, players) VALUES (NEW.day, NEW.score / 100, 1)
  ON CONFLICT (day, step) DO UPDATE SET players = players + 1;
END;

CREATE TRIGGER IF NOT EXISTS score_removed AFTER DELETE ON scores
BEGIN
  UPDATE steps SET players = players - 1 WHERE day = OLD.day AND step = OLD.score / 100;
END;
