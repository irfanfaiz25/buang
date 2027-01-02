-- Scores of the public lists. Separate from the visitor numbers, so trouble with one never touches the other.
-- Every written row counts towards the free daily allowance, also rows of an index. See daily/README.md.

CREATE TABLE IF NOT EXISTS scores (
  -- The name of the list: a day like 2027-01-31, or the Monday of a week like w2027-01-25. See src/game/lists.ts.
  day TEXT NOT NULL,
  -- Random, made for one device and one list.
  id TEXT NOT NULL,
  name TEXT NOT NULL,
  score INTEGER NOT NULL,
  -- When this score was reached (seconds). The earlier one wins a tie.
  at INTEGER NOT NULL,
  -- The throws of the round, to play it again and check the score. See src/game/log-code.ts.
  throws TEXT NOT NULL,
  -- CHALLENGE_VERSION it was played with. Other rules can give another score.
  version INTEGER NOT NULL,
  -- 0: not played again yet, 1: right, 2: wrong.
  checked INTEGER NOT NULL DEFAULT 0,
  -- The best throw alone, as the checker found it, for everybody to watch. See encodeChallenge. Never the whole
  -- round: somebody could send that again as their own.
  best TEXT,
  -- 1: taken off the list by the owner.
  hidden INTEGER NOT NULL DEFAULT 0,
  -- The round that was played, for a list of a week. Null for a day, where it follows from the secret.
  seed INTEGER,
  PRIMARY KEY (day, id)
) WITHOUT ROWID;

-- Only what the list shows, so made-up scores that were found do not slow it down.
CREATE INDEX IF NOT EXISTS ranking ON scores (day, score DESC, at) WHERE hidden = 0 AND checked < 2;

-- How many players on the list have a score in each step of 100 points, so a place never needs all scores.
CREATE TABLE IF NOT EXISTS steps (
  day TEXT NOT NULL,
  step INTEGER NOT NULL,
  players INTEGER NOT NULL,
  PRIMARY KEY (day, step)
) WITHOUT ROWID;

-- Scores received per day for both kinds of lists together, to stop before the allowance is gone.
CREATE TABLE IF NOT EXISTS days (
  day TEXT PRIMARY KEY,
  received INTEGER NOT NULL
) WITHOUT ROWID;

-- What the owner chose in the admin panel, and when scores were last checked.
CREATE TABLE IF NOT EXISTS settings (
  name TEXT PRIMARY KEY,
  value TEXT NOT NULL
) WITHOUT ROWID;

CREATE TRIGGER IF NOT EXISTS score_added AFTER INSERT ON scores WHEN NEW.hidden = 0 AND NEW.checked < 2
BEGIN
  INSERT INTO steps (day, step, players) VALUES (NEW.day, NEW.score / 100, 1)
  ON CONFLICT (day, step) DO UPDATE SET players = players + 1;
END;

CREATE TRIGGER IF NOT EXISTS score_changed AFTER UPDATE OF score, checked, hidden ON scores
WHEN NEW.score / 100 <> OLD.score / 100 OR (NEW.hidden = 0 AND NEW.checked < 2) <> (OLD.hidden = 0 AND OLD.checked < 2)
BEGIN
  UPDATE steps SET players = players - 1 WHERE day = OLD.day AND step = OLD.score / 100 AND OLD.hidden = 0 AND OLD.checked < 2;
  INSERT INTO steps (day, step, players) SELECT NEW.day, NEW.score / 100, 1 WHERE NEW.hidden = 0 AND NEW.checked < 2
  ON CONFLICT (day, step) DO UPDATE SET players = players + 1;
END;

CREATE TRIGGER IF NOT EXISTS score_removed AFTER DELETE ON scores WHEN OLD.hidden = 0 AND OLD.checked < 2
BEGIN
  UPDATE steps SET players = players - 1 WHERE day = OLD.day AND step = OLD.score / 100;
END;
