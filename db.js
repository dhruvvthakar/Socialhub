import { DatabaseSync } from "node:sqlite";
import {
  randomBytes,
  createCipheriv,
  createDecipheriv,
  createHmac,
  scryptSync,
  timingSafeEqual,
} from "node:crypto";
import fs from "node:fs";
export const env = process.env,
  origin = env.ORIGIN || "http://localhost:4173",
  dir = env.DATA || "./data",
  id = () => randomBytes(24).toString("hex");
process.umask(0o077);
fs.mkdirSync(dir, { recursive: true });
if (!env.KEY && !fs.existsSync(dir + "/key"))
  fs.writeFileSync(dir + "/key", id(), { flag: "wx" });
const key = createHmac("sha256", env.KEY || fs.readFileSync(dir + "/key"))
  .update("relay")
  .digest();
export const sign = (x) => createHmac("sha256", key).update(x).digest("hex");
export function seal(x) {
  const iv = randomBytes(12),
    c = createCipheriv("aes-256-gcm", key, iv);
  return Buffer.concat([
    iv,
    c.update(JSON.stringify(x)),
    c.final(),
    c.getAuthTag(),
  ]).toString("base64");
}
export function open(x) {
  let b = Buffer.from(x, "base64"),
    c = createDecipheriv("aes-256-gcm", key, b.subarray(0, 12));
  c.setAuthTag(b.subarray(-16));
  return JSON.parse(Buffer.concat([c.update(b.subarray(12, -16)), c.final()]));
}
export const db = new DatabaseSync(dir + "/relay.db"),
  run = (s, ...p) => db.prepare(s).run(...p),
  all = (s, ...p) => db.prepare(s).all(...p),
  one = (s, ...p) => db.prepare(s).get(...p);
db.exec(`pragma busy_timeout=5000;pragma journal_mode=WAL;
create table if not exists users(email text primary key,salt,hash,role,zone);
create table if not exists sessions(s primary key,email,expires,state);
create table if not exists brands(id primary key,name,color,description,logo);
create table if not exists accounts(id primary key,name,platform,brand,remote,grantData,sync,mode,unique(platform,remote));
create table if not exists media(id primary key,name,brand,type,created);
create table if not exists batches(id primary key);
create table if not exists jobs(id primary key,account,brand,name,platform,caption,files,due integer,status,error,remote,url,tries,updated integer,metrics);
create index if not exists queue on jobs(status,due);
create table if not exists events(time,email,action,job,detail);
create table if not exists health(t);`);
export function tx(f) {
  db.exec("begin immediate");
  try {
    const r = f();
    db.exec("commit");
    return r;
  } catch (e) {
    db.exec("rollback");
    throw e;
  }
}
export function check(ok, message = "Invalid input") {
  if (!ok) throw Error(message);
}
export function user(email, password, role) {
  check(
    /^\S+@\S+\.\S+$/.test(email) && password?.length >= 12,
    "Enter an email and at least 12 password characters",
  );
  let salt = id();
  run(
    "insert into users values(?,?,?,?,?)",
    email,
    salt,
    scryptSync(password, salt, 64),
    role,
    "Asia/Kolkata",
  );
}
export const verify = (u, p) =>
  u && timingSafeEqual(u.hash, scryptSync(p, u.salt, 64));
export function audit(email, action, j = "") {
  run(
    "insert into events values(?,?,?,?,?)",
    Date.now(),
    email,
    action,
    j,
    j ? JSON.stringify(one("select * from jobs where id=?", j) || null) : "",
  );
}
export function saveBatch({ key, rows }, u) {
  return tx(() => {
    check(
      key && rows.length && rows.length <= 500,
      "Select destinations (maximum 500 deliveries)",
    );
    if (!run("insert or ignore into batches values(?)", key).changes) return;
    for (let { job, account, caption, files, due, status, version } of rows) {
      let a = one("select * from accounts where id=?", account),
        old = one("select * from jobs where id=?", job || "");
      check(
        a &&
          (!job ||
            (old &&
              old.account === account &&
              old.updated === version &&
              !["Published", "Publishing"].includes(old.status))),
        "Account or post changed. Reload first.",
      );
      check(
        [
          "Draft",
          "Pending Approval",
          "Scheduled",
          "Cancelled",
          "Approved",
        ].includes(status),
      );
      if (u.role !== "owner")
        check(
          ["Draft", "Pending Approval"].includes(status) &&
            (!old || ["Draft", "Pending Approval"].includes(old.status)),
          "Owner approval required",
        );
      check(
        Number.isSafeInteger(due) &&
          typeof caption === "string" &&
          Array.isArray(files),
      );
      let m = files.map((x) => one("select * from media where id=?", x)?.type);
      check(m.every(Boolean), "Media missing");
      if (!["Draft", "Cancelled"].includes(status)) {
        check(a.mode !== "Disconnected", "Reconnect the destination");
        check(caption.trim() || m.length, "Add text or media");
        let ig = a.platform === "Instagram",
          li = a.platform === "LinkedIn";
        check(
          [...caption].length <= (ig ? 2200 : li ? 3000 : 63206),
          "Caption too long for " + a.platform,
        );
        check(!ig || m.length, "Instagram requires media");
        check(
          m.length <= (li ? 20 : ig ? 10 : 1) &&
            (!m.includes("video/mp4") || m.length === 1) &&
            (!m.includes("application/pdf") || (li && m.length === 1)),
          "Use one video, one LinkedIn PDF, up to 10 Instagram or 20 LinkedIn images, or one Facebook image",
        );
      }
      let j = job || id();
      run(
        "insert or replace into jobs values(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
        j,
        account,
        old?.brand ?? a.brand,
        a.name,
        a.platform,
        caption,
        JSON.stringify(files),
        due,
        status,
        "",
        "",
        "",
        0,
        Date.now(),
        null,
      );
      audit(u.email, status + " · " + a.name, j);
    }
  });
}
