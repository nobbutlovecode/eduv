CREATE TABLE IF NOT EXISTS accounts (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  blocked_until BIGINT NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS admins (account_id TEXT PRIMARY KEY REFERENCES accounts(id));
CREATE TABLE IF NOT EXISTS users (account_id TEXT PRIMARY KEY REFERENCES accounts(id));
CREATE TABLE IF NOT EXISTS tutors (account_id TEXT PRIMARY KEY REFERENCES accounts(id));

CREATE TABLE IF NOT EXISTS listings (
  account_id TEXT PRIMARY KEY REFERENCES accounts(id),
  title TEXT NOT NULL,
  subjects TEXT NOT NULL,
  mode TEXT NOT NULL CHECK (mode IN ('online', 'offline', 'both')),
  rate INTEGER NOT NULL CHECK (rate > 0),
  qualification TEXT NOT NULL,
  experience INTEGER NOT NULL CHECK (experience >= 0),
  bio TEXT NOT NULL,
  city TEXT NOT NULL,
  district TEXT NOT NULL,
  latitude DOUBLE PRECISION NOT NULL CHECK (latitude BETWEEN -90 AND 90),
  longitude DOUBLE PRECISION NOT NULL CHECK (longitude BETWEEN -180 AND 180),
  portrait INTEGER CHECK (portrait BETWEEN 0 AND 5),
  rating DOUBLE PRECISION CHECK (rating BETWEEN 0 AND 5),
  review_count INTEGER NOT NULL DEFAULT 0,
  visible INTEGER NOT NULL DEFAULT 1 CHECK (visible IN (0, 1)),
  updated_at BIGINT NOT NULL
);

CREATE TABLE IF NOT EXISTS requests (
  id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL REFERENCES accounts(id),
  kind TEXT NOT NULL CHECK (kind IN ('apply', 'location', 'resign')),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  payload TEXT NOT NULL,
  fields TEXT NOT NULL DEFAULT '[]',
  note TEXT NOT NULL DEFAULT '',
  created_at BIGINT NOT NULL,
  reviewed_by TEXT REFERENCES admins(account_id),
  reviewed_at BIGINT
);
CREATE UNIQUE INDEX IF NOT EXISTS requests_one_pending ON requests (account_id) WHERE status = 'pending';

CREATE TABLE IF NOT EXISTS conversations (
  id TEXT PRIMARY KEY,
  learner_id TEXT NOT NULL REFERENCES accounts(id),
  tutor_id TEXT NOT NULL REFERENCES accounts(id),
  updated_at BIGINT NOT NULL,
  archived_at BIGINT,
  CHECK (learner_id <> tutor_id)
);
CREATE UNIQUE INDEX IF NOT EXISTS conversations_one_active ON conversations (learner_id, tutor_id) WHERE archived_at IS NULL;
CREATE INDEX IF NOT EXISTS conversations_by_tutor ON conversations (tutor_id);

CREATE TABLE IF NOT EXISTS messages (
  id TEXT PRIMARY KEY,
  conversation_id TEXT NOT NULL REFERENCES conversations(id),
  sender_id TEXT NOT NULL REFERENCES accounts(id),
  body TEXT NOT NULL,
  sent_at BIGINT NOT NULL
);
CREATE INDEX IF NOT EXISTS messages_by_conversation ON messages (conversation_id, sent_at);

CREATE TABLE IF NOT EXISTS enrollments (
  conversation_id TEXT PRIMARY KEY REFERENCES conversations(id),
  learner_confirmed INTEGER NOT NULL DEFAULT 0 CHECK (learner_confirmed IN (0, 1)),
  tutor_confirmed INTEGER NOT NULL DEFAULT 0 CHECK (tutor_confirmed IN (0, 1))
);

CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  account_id TEXT NOT NULL REFERENCES accounts(id),
  expires_at BIGINT NOT NULL
);
