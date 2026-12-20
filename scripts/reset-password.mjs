#!/usr/bin/env node
/**
 * Forgot your password? Run this in your host's console (or `docker exec`):
 *
 *   npm run reset-password
 *
 * It asks for a new password, stores it, and signs out every device. Same
 * storage as lib/auth.ts: a scrypt hash in the settings table. Plain
 * JavaScript, so it runs inside the Docker image without a build step.
 */
import { randomBytes, scryptSync } from "node:crypto";
import { existsSync } from "node:fs";
import { createInterface } from "node:readline";
import { DatabaseSync } from "node:sqlite";

const MIN = 10; // PASSWORD_MIN in lib/setup.ts
const dbPath = process.env.DB_PATH ?? "./data/publik.db";

if (process.env.AUTH_PASSWORD) {
  console.error("This Publik's password is set on the server (AUTH_PASSWORD). Change it there instead.");
  process.exit(1);
}
if (!existsSync(dbPath)) {
  console.error(`No database at ${dbPath}. Set DB_PATH to where Publik keeps it (in the Docker image: /data/publik.db).`);
  process.exit(1);
}

// one reader, read line by line, for both questions: with piped input both
// lines can arrive before the second question is asked
const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: Boolean(process.stdin.isTTY) });
// on a terminal, don't echo what is typed
if (process.stdin.isTTY) rl._writeToOutput = () => {};
const lines = rl[Symbol.asyncIterator]();
async function ask(question) {
  process.stdout.write(question);
  const { value } = await lines.next();
  if (process.stdin.isTTY) process.stdout.write("\n");
  return value ?? "";
}

const first = await ask("New password: ");
if (first.length < MIN) {
  rl.close();
  console.error(`Choose a password with at least ${MIN} characters.`);
  process.exit(1);
}
const second = await ask("New password again: ");
rl.close();
if (first !== second) {
  console.error("The two passwords don't match. Nothing was changed.");
  process.exit(1);
}

const salt = randomBytes(16);
const hash = `scrypt$${salt.toString("hex")}$${scryptSync(first, salt, 64).toString("hex")}`;
const db = new DatabaseSync(dbPath);
db.exec("PRAGMA busy_timeout = 5000");
db.prepare(
  "INSERT INTO settings (key, value) VALUES ('auth_password_hash', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
).run(hash);
db.prepare("DELETE FROM sessions").run();
db.close();
console.log("Password changed, and every device is signed out. Sign in with the new password.");
