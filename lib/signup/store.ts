import { randomBytes } from "node:crypto";
import { db } from "@/db/client";

/** One hosted Publik, from signup to deletion. */
export type Signup = {
  id: number;
  username: string;
  address: string;
  email: string;
  /** secret in the account link we email; treat like a password-reset link */
  token: string;
  /** waiting → trial → active | paused; active → cancelled → paused; paused → deleted */
  status: "waiting" | "trial" | "active" | "cancelled" | "paused" | "deleted";
  created_at: string;
  ready_at: string | null;
  trial_ends_at: string | null;
  reminded_at: string | null;
  paused_at: string | null;
  paid_until: string | null;
  mollie_customer_id: string | null;
  mollie_subscription_id: string | null;
};

let ready = false;
function init() {
  if (ready) return;
  db.exec(`
    CREATE TABLE IF NOT EXISTS signups (
      id INTEGER PRIMARY KEY,
      username TEXT NOT NULL,
      address TEXT NOT NULL UNIQUE,
      email TEXT NOT NULL,
      token TEXT NOT NULL UNIQUE,
      status TEXT NOT NULL DEFAULT 'waiting',
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
      ready_at TEXT, trial_ends_at TEXT, reminded_at TEXT, paused_at TEXT, paid_until TEXT,
      mollie_customer_id TEXT, mollie_subscription_id TEXT UNIQUE
    );
    CREATE TABLE IF NOT EXISTS signup_events (
      id INTEGER PRIMARY KEY,
      signup_id INTEGER,
      at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
      kind TEXT NOT NULL,
      detail TEXT
    );
    -- Mollie can call the webhook more than once for the same payment
    CREATE TABLE IF NOT EXISTS signup_payments (
      payment_id TEXT NOT NULL,
      status TEXT NOT NULL,
      PRIMARY KEY (payment_id, status)
    );
  `);
  ready = true;
}

const one = (sql: string, ...args: (string | number | null)[]) => {
  init();
  return db.prepare(sql).get(...args) as Signup | undefined;
};
export const all = (sql: string, ...args: (string | number | null)[]) => {
  init();
  return db.prepare(sql).all(...args) as Signup[];
};

export const newToken = () => randomBytes(24).toString("base64url");
export const byToken = (t: string) => one("SELECT * FROM signups WHERE token = ?", t);
export const byAddress = (a: string) => one("SELECT * FROM signups WHERE address = ?", a);
export const byId = (id: number) => one("SELECT * FROM signups WHERE id = ?", id);
export const bySubscription = (id: string) => one("SELECT * FROM signups WHERE mollie_subscription_id = ?", id);

/** Insert a signup; false when the address is already taken. */
export function create(username: string, address: string, email: string, token: string): Signup | null {
  init();
  try {
    const r = db.prepare("INSERT INTO signups (username, address, email, token) VALUES (?, ?, ?, ?)").run(username, address, email, token);
    log(Number(r.lastInsertRowid), "signed_up");
    return byId(Number(r.lastInsertRowid)) ?? null;
  } catch {
    return null;
  }
}

export function update(id: number, fields: Partial<Omit<Signup, "id">>) {
  init();
  const keys = Object.keys(fields) as (keyof typeof fields)[];
  db.prepare(`UPDATE signups SET ${keys.map((k) => `${k} = ?`).join(", ")} WHERE id = ?`).run(
    ...keys.map((k) => (fields[k] ?? null) as string | number | null),
    id,
  );
}

export function log(signupId: number, kind: string, detail: string | null = null) {
  init();
  db.prepare("INSERT INTO signup_events (signup_id, kind, detail) VALUES (?, ?, ?)").run(signupId, kind, detail);
}

export function events(signupId: number) {
  init();
  return db.prepare("SELECT at, kind, detail FROM signup_events WHERE signup_id = ? ORDER BY id").all(signupId);
}

export function handled(paymentId: string, status: string): boolean {
  init();
  return !!db.prepare("SELECT 1 FROM signup_payments WHERE payment_id = ? AND status = ?").get(paymentId, status);
}
export function markHandled(paymentId: string, status: string) {
  init();
  db.prepare("INSERT OR IGNORE INTO signup_payments (payment_id, status) VALUES (?, ?)").run(paymentId, status);
}

export const isoIn = (days: number, from = new Date()) => new Date(from.getTime() + days * 86_400_000).toISOString();
export function addMonth(iso: string): string {
  const d = new Date(iso);
  d.setUTCMonth(d.getUTCMonth() + 1);
  return d.toISOString();
}
