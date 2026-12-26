export const SCHEMA = /* sql */ `
CREATE TABLE IF NOT EXISTS merchants(id TEXT PRIMARY KEY, name_ar TEXT NOT NULL, name_en TEXT NOT NULL, category TEXT NOT NULL,
  about_ar TEXT NOT NULL, about_en TEXT NOT NULL, min INTEGER NOT NULL, active INTEGER NOT NULL DEFAULT 1);
CREATE TABLE IF NOT EXISTS orgs(id TEXT PRIMARY KEY, name_ar TEXT NOT NULL, name_en TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS staff(id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE, name_ar TEXT NOT NULL, name_en TEXT NOT NULL,
  role TEXT NOT NULL CHECK(role IN ('maker','approver','cashier','ops')), org_id TEXT REFERENCES orgs, merchant_id TEXT REFERENCES merchants, pass TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS sessions(hash TEXT PRIMARY KEY, kind TEXT NOT NULL, subject TEXT NOT NULL, expires_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS otps(phone TEXT PRIMARY KEY, hash TEXT NOT NULL, expires_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS limits(key TEXT PRIMARY KEY, count INTEGER NOT NULL, reset_at INTEGER NOT NULL);

CREATE TABLE IF NOT EXISTS pots(id TEXT PRIMARY KEY, token TEXT NOT NULL UNIQUE, manage_hash TEXT NOT NULL, title TEXT NOT NULL, occasion TEXT NOT NULL,
  for_name TEXT NOT NULL, for_phone TEXT NOT NULL, organiser_name TEXT NOT NULL, organiser_phone TEXT NOT NULL, target INTEGER NOT NULL,
  closes_at INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'open' CHECK(status IN ('open','sent','cancelled')), created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS shares(id TEXT PRIMARY KEY, pot_id TEXT NOT NULL REFERENCES pots, name TEXT NOT NULL, wish TEXT NOT NULL,
  amount INTEGER NOT NULL CHECK(amount>0), payment_ref TEXT NOT NULL, refunded INTEGER NOT NULL DEFAULT 0, at INTEGER NOT NULL);

CREATE TABLE IF NOT EXISTS intents(id TEXT PRIMARY KEY, purpose TEXT NOT NULL CHECK(purpose IN ('order','share')), idem TEXT NOT NULL, print TEXT NOT NULL,
  amount INTEGER NOT NULL CHECK(amount>0), state TEXT NOT NULL CHECK(state IN ('started','charged','used','declined','undone')), ref TEXT, at INTEGER NOT NULL, UNIQUE(purpose, idem));
CREATE TABLE IF NOT EXISTS transfers(id TEXT PRIMARY KEY, kind TEXT NOT NULL CHECK(kind IN ('topup','settlement')), party TEXT NOT NULL, amount INTEGER NOT NULL CHECK(amount>0), at INTEGER NOT NULL);

CREATE TABLE IF NOT EXISTS batches(id TEXT PRIMARY KEY, org_id TEXT NOT NULL REFERENCES orgs, title TEXT NOT NULL, occasion TEXT NOT NULL, message TEXT NOT NULL,
  send_at INTEGER NOT NULL, face INTEGER NOT NULL, created_by TEXT NOT NULL REFERENCES staff,
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','rejected')), decided_by TEXT REFERENCES staff, decided_at INTEGER,
  receipt_no INTEGER UNIQUE, created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS batch_rows(batch_id TEXT NOT NULL REFERENCES batches, name TEXT NOT NULL, phone TEXT NOT NULL, amount INTEGER NOT NULL);

CREATE TABLE IF NOT EXISTS orders(id TEXT PRIMARY KEY, token TEXT NOT NULL UNIQUE, manage_hash TEXT NOT NULL, idem TEXT NOT NULL UNIQUE,
  kind TEXT NOT NULL CHECK(kind IN ('personal','qattah','business')), payer_name TEXT NOT NULL, payer_phone TEXT, org_id TEXT REFERENCES orgs,
  pot_id TEXT REFERENCES pots, batch_id TEXT REFERENCES batches, total INTEGER NOT NULL, payment_ref TEXT, created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS gifts(id TEXT PRIMARY KEY, order_id TEXT NOT NULL REFERENCES orders, token_hash TEXT NOT NULL UNIQUE, token_enc TEXT NOT NULL, misses INTEGER NOT NULL DEFAULT 0, name TEXT NOT NULL, phone TEXT NOT NULL,
  amount INTEGER NOT NULL CHECK(amount>0), merchant_id TEXT REFERENCES merchants, occasion TEXT NOT NULL, message TEXT NOT NULL, lang TEXT NOT NULL,
  status TEXT NOT NULL CHECK(status IN ('scheduled','sent','delivered','failed','opened','claimed','returned','expired')),
  send_at INTEGER NOT NULL, expires_at INTEGER NOT NULL, reminders INTEGER NOT NULL DEFAULT 0, view_hash TEXT, thanks TEXT, created_at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS gifts_due ON gifts(status, send_at);
CREATE INDEX IF NOT EXISTS gifts_expiry ON gifts(status, expires_at);
CREATE TABLE IF NOT EXISTS events(id INTEGER PRIMARY KEY AUTOINCREMENT, gift_id TEXT NOT NULL REFERENCES gifts, type TEXT NOT NULL, detail TEXT, at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS outbox(id INTEGER PRIMARY KEY AUTOINCREMENT, gift_id TEXT REFERENCES gifts, phone TEXT NOT NULL, channel TEXT NOT NULL, kind TEXT NOT NULL,
  body TEXT NOT NULL, link TEXT, status TEXT NOT NULL DEFAULT 'queued', attempts INTEGER NOT NULL DEFAULT 0, next_at INTEGER NOT NULL, at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS cards(id TEXT PRIMARY KEY, gift_id TEXT NOT NULL REFERENCES gifts, merchant_id TEXT NOT NULL REFERENCES merchants,
  amount INTEGER NOT NULL, balance INTEGER NOT NULL CHECK(balance>=0), expired INTEGER NOT NULL DEFAULT 0, code_enc TEXT NOT NULL, code_hash TEXT NOT NULL UNIQUE, expires_at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS cards_expiry ON cards(expires_at) WHERE balance>0;
CREATE TABLE IF NOT EXISTS redemptions(id TEXT PRIMARY KEY, card_id TEXT NOT NULL REFERENCES cards, merchant_id TEXT NOT NULL, idem TEXT NOT NULL,
  amount INTEGER NOT NULL CHECK(amount>0), balance_after INTEGER NOT NULL, staff_id TEXT NOT NULL, at INTEGER NOT NULL,
  UNIQUE(merchant_id, idem));
CREATE TABLE IF NOT EXISTS refunds(id TEXT PRIMARY KEY, payment_ref TEXT NOT NULL, amount INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'queued', attempts INTEGER NOT NULL DEFAULT 0, next_at INTEGER NOT NULL, at INTEGER NOT NULL);

CREATE TABLE IF NOT EXISTS ledger(id INTEGER PRIMARY KEY AUTOINCREMENT, txn TEXT NOT NULL, account TEXT NOT NULL, amount INTEGER NOT NULL, memo TEXT NOT NULL, ref TEXT NOT NULL, at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS ledger_account ON ledger(account);
CREATE TRIGGER IF NOT EXISTS ledger_no_update BEFORE UPDATE ON ledger BEGIN SELECT RAISE(ABORT,'ledger is append-only'); END;
CREATE TRIGGER IF NOT EXISTS ledger_no_delete BEFORE DELETE ON ledger BEGIN SELECT RAISE(ABORT,'ledger is append-only'); END;
CREATE TABLE IF NOT EXISTS audit(id INTEGER PRIMARY KEY AUTOINCREMENT, actor TEXT NOT NULL, action TEXT NOT NULL, ref TEXT NOT NULL, at INTEGER NOT NULL);
`;
