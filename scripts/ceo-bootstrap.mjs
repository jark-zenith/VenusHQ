#!/usr/bin/env node
// Protected CEO bootstrap. Creates the single CEO (super-admin) account directly in the local database.
// It can only be run by someone with shell access to the server, which is what protects it:
// there is no web route that can create or promote a CEO.
//
//   npm run ceo:bootstrap                  interactive
//   npm run ceo:bootstrap -- --reset-password   reset the existing CEO's password
//
// Non-interactive (e.g. CI): VENUSHQ_CEO_EMAIL, VENUSHQ_CEO_NAME, VENUSHQ_CEO_PASSWORD.
import { createInterface } from "node:readline/promises";
import { stdin, stdout, exit, argv, env } from "node:process";
import { config } from "../server/config.mjs";
import { openDb } from "../server/db.mjs";
import { createAuth, validatePassword, EMAIL_RE } from "../server/auth.mjs";
import { hashSecret } from "../server/meetings.mjs";
import { seedDb } from "../server/platform.mjs";

const db = openDb(config.dataDir);
seedDb(db);
const auth = createAuth(db);
const existing = db.get("select * from users where role = 'ceo'");
const reset = argv.includes("--reset-password");

const rl = createInterface({ input: stdin, output: stdout });
const ask = async (q, hidden = false) => {
  if (!hidden || !stdin.isTTY) return (await rl.question(q)).trim();
  // Hide password input on a terminal.
  const write = rl._writeToOutput; rl._writeToOutput = (s) => { if (s.includes(q)) write.call(rl, s); else write.call(rl, "*"); };
  const a = await rl.question(q); rl._writeToOutput = write; stdout.write("\n"); return a;
};
const done = (msg, code = 0) => { rl.close(); db.close(); console.log(msg); exit(code); };

if (existing && !reset) done(`A CEO account already exists (${existing.email}). Use --reset-password to change its password.`, 1);

const password = env.VENUSHQ_CEO_PASSWORD || (await ask("CEO password (10+ chars, letters and numbers): ", true));
const pwErr = validatePassword(password);
if (pwErr) done(pwErr, 1);
if (!env.VENUSHQ_CEO_PASSWORD) { const again = await ask("Repeat password: ", true); if (again !== password) done("Passwords do not match.", 1); }

if (existing && reset) {
  db.run("update users set password_hash = ?, status = 'active' where id = ?", hashSecret(password), existing.id);
  db.run("delete from sessions where user_id = ?", existing.id);
  db.run("insert into audit_log(at,actor_id,actor_role,action,target) values (?,?,?,?,?)", Date.now(), existing.id, "ceo", "bootstrap.reset_password", existing.id);
  done(`CEO password reset for ${existing.email}. All CEO sessions were signed out.`);
}

const email = (env.VENUSHQ_CEO_EMAIL || (await ask("CEO email: "))).toLowerCase();
if (!EMAIL_RE.test(email)) done("That email address is not valid.", 1);
const name = env.VENUSHQ_CEO_NAME || (await ask("CEO display name: "));
if (name.trim().length < 2) done("Please give a display name.", 1);
if (db.get("select 1 from users where email = ? collate nocase", email)) done("That email already belongs to an account. Use a different email for the CEO.", 1);

const u = auth.createUser({ email, name, password, role: "ceo", department: "Executive", title: "Founder & CEO" });
db.run("insert into audit_log(at,actor_id,actor_role,action,target) values (?,?,?,?,?)", Date.now(), u.id, "ceo", "bootstrap.create_ceo", u.id);
done(`CEO account created for ${email}. Sign in at /login, then open the Control Centre at /admin.`);
