import { DatabaseSync } from "node:sqlite";
import { randomBytes } from "node:crypto";
import { config } from "./config.mjs";

export const db = new DatabaseSync(config.dbPath);
db.exec(`
  PRAGMA journal_mode = WAL;
  CREATE TABLE IF NOT EXISTS signups (
    id INTEGER PRIMARY KEY,
    username TEXT NOT NULL,
    address TEXT NOT NULL UNIQUE,
    email TEXT NOT NULL,
    -- Secret in the account link we email. Treat like a password-reset link.
    token TEXT NOT NULL UNIQUE,
    -- waiting: signed up, not set up yet. trial: set up, trial running.
    -- active: paying. cancelled: paid until paid_until, then stops.
    -- paused: trial ended without payment. deleted: gone.
    status TEXT NOT NULL DEFAULT 'waiting',
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    ready_at TEXT,
    trial_ends_at TEXT,
    reminded_at TEXT,
    paused_at TEXT,
    paid_until TEXT,
    mollie_customer_id TEXT,
    mollie_subscription_id TEXT UNIQUE
  );
  CREATE TABLE IF NOT EXISTS events (
    id INTEGER PRIMARY KEY,
    signup_id INTEGER,
    at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    kind TEXT NOT NULL,
    detail TEXT
  );
  -- Mollie can call the webhook more than once for the same payment.
  CREATE TABLE IF NOT EXISTS handled_payments (
    payment_id TEXT NOT NULL,
    status TEXT NOT NULL,
    PRIMARY KEY (payment_id, status)
  );
`);

export const newToken = () => randomBytes(24).toString("base64url");

export function log(signupId, kind, detail = null) {
  db.prepare("INSERT INTO events (signup_id, kind, detail) VALUES (?, ?, ?)").run(
    signupId, kind, detail == null ? null : String(detail));
}

export const byToken = (token) =>
  db.prepare("SELECT * FROM signups WHERE token = ?").get(String(token));
export const byAddress = (address) =>
  db.prepare("SELECT * FROM signups WHERE address = ?").get(address);
export const bySubscription = (id) =>
  db.prepare("SELECT * FROM signups WHERE mollie_subscription_id = ?").get(id);
export const byId = (id) => db.prepare("SELECT * FROM signups WHERE id = ?").get(id);

export function update(id, fields) {
  const keys = Object.keys(fields);
  db.prepare(`UPDATE signups SET ${keys.map((k) => `${k} = ?`).join(", ")} WHERE id = ?`)
    .run(...keys.map((k) => fields[k]), id);
}

// Dates are stored as ISO strings in UTC.
export const isoIn = (days, from = new Date()) =>
  new Date(from.getTime() + days * 86400000).toISOString();
export const addMonth = (iso) => {
  const d = new Date(iso);
  d.setUTCMonth(d.getUTCMonth() + 1);
  return d.toISOString();
};

export const handled = (paymentId, status) =>
  !!db.prepare("SELECT 1 FROM handled_payments WHERE payment_id = ? AND status = ?").get(paymentId, status);
export const markHandled = (paymentId, status) =>
  db.prepare("INSERT OR IGNORE INTO handled_payments (payment_id, status) VALUES (?, ?)").run(paymentId, status);
