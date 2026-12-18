import express from "express";
import helmet from "helmet";
import { rateLimit } from "express-rate-limit";
import multer from "multer";
import sharp from "sharp";
import { fileTypeFromBuffer } from "file-type";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import {
  env,
  origin,
  dir,
  id,
  one,
  all,
  run,
  sign,
  user,
  verify,
  check,
  audit,
  saveBatch,
} from "./db.js";
import {
  configureMeta,
  metaConfig,
  authorize,
  discover,
  metrics,
} from "./networks.js";
const app = express(),
  secure = origin.startsWith("https://");
if (
  !secure &&
  (!["localhost", "127.0.0.1"].includes(new URL(origin).hostname) ||
    (env.HOST && env.HOST !== "127.0.0.1"))
)
  throw Error("Remote installations require HTTPS");
if (secure && (!env.KEY || env.KEY.length < 32))
  throw Error("Set a strong KEY");
if (!one("select email from users") && env.ADMIN_PASSWORD)
  user(env.ADMIN_EMAIL, env.ADMIN_PASSWORD, "owner");
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: { "upgrade-insecure-requests": secure ? [] : null },
    },
    referrerPolicy: { policy: "no-referrer" },
  }),
  express.static("public"),
  express.json({ limit: "5mb" }),
);
function asset(res, x) {
  let m = one("select * from media where id=?", x);
  check(m, "Missing asset");
  if (m.type === "application/pdf") res.attachment("document.pdf");
  res.type(m.type).sendFile(path.resolve(dir, x));
}
app.get("/asset/:id", (req, res) => {
  let { exp, sig } = req.query;
  check(exp > Date.now() && sig === sign(req.params.id + ":" + exp));
  asset(res, req.params.id);
});
app.use((req, res, next) => {
  res.set("Cache-Control", "no-store");
  if (req.headers.host !== new URL(origin).host) return res.sendStatus(403);
  if (req.method !== "GET" && req.headers.origin !== origin)
    return res.sendStatus(403);
  req.sid = sign(
    req.headers.cookie?.match(/(?:^|; )relay=([a-f0-9]+)/)?.[1] || "",
  );
  req.u = one(
    "select users.email,role,zone,state from sessions join users using(email) where s=? and expires>?",
    req.sid,
    Date.now(),
  );
  next();
});
app.get("/state", (req, res) => {
  if (!req.u)
    return res.json({ setup: !one("select email from users") && !secure });
  let { email, role, zone } = req.u;
  res.json({
    email,
    role,
    zone,
    brands: all("select * from brands"),
    accounts: all("select id,name,brand,platform,sync,mode from accounts"),
    media: all("select * from media order by created desc"),
    jobs: all("select * from jobs order by due").map((j) => ({
      ...j,
      files: JSON.parse(j.files),
    })),
    events: all(
      "select time,email,action,job from events order by time desc limit 100",
    ),
    online: !!one("select * from health where t>?", Date.now() - 30000),
    meta: !!metaConfig().client_id,
    metaSetup: role === "owner" && !env.META_ID && !env.META_SECRET,
    linkedin: !!(env.LI_ID && env.LI_SECRET),
  });
});
app.post("/login", rateLimit({ windowMs: 600000, limit: 20 }), (req, res) => {
  let { email, password } = req.body;
  if (!secure && !one("select email from users"))
    user(email, password, "owner");
  check(
    verify(one("select * from users where email=?", email), password),
    "Invalid credentials",
  );
  let s = id();
  run("delete from sessions where expires<?", Date.now());
  run(
    "insert into sessions values(?,?,?,null)",
    sign(s),
    email,
    Date.now() + 86400000,
  );
  res
    .cookie("relay", s, {
      secure,
      httpOnly: true,
      sameSite: "lax",
      maxAge: 86400000,
    })
    .json({});
});
app.use((req, res, next) => (req.u ? next() : res.sendStatus(401)));
app.get("/file/:id", (req, res) => asset(res, req.params.id));
const owner = (req) => check(req.u.role === "owner", "Owner access required");
app.get("/callback/:p", async (req, res) => {
  owner(req);
  const p = req.params.p,
    state = req.query.state;
  const back = (result) =>
    res.redirect("/?connection=" + result + "#Social%20accounts");
  if (
    typeof state !== "string" ||
    !req.u.state ||
    req.u.state !== sign(p + state)
  )
    return back("expired");
  run("update sessions set state=null where s=?", req.sid);
  if (!req.query.code) return back("cancelled");
  try {
    const n = await discover(p, req.query.code, req.u.email);
    return back("ok&count=" + n);
  } catch (e) {
    return back(e.message.startsWith("No eligible") ? "empty" : "failed");
  }
});
app.post(
  "/upload",
  multer({ limits: { fileSize: 150 * 1024 ** 2, files: 1 } }).single("file"),
  async (req, res) => {
    let x = id(),
      buf = req.file.buffer,
      m = (await fileTypeFromBuffer(buf))?.mime;
    check(
      ["image/jpeg", "image/png", "application/pdf", "video/mp4"].includes(m),
      "Expected JPG, PNG, PDF or MP4",
    );
    if (m.startsWith("image")) {
      buf = await sharp(buf, { limitInputPixels: 40000000 })
        .rotate()
        .flatten({ background: "#fff" })
        .jpeg({ quality: 93 })
        .toBuffer();
      m = "image/jpeg";
      check(buf.length <= 8 * 1024 ** 2, "Image exceeds 8 MB");
    }
    if (m === "application/pdf")
      check(
        buf.length <= 100 * 1024 ** 2 && buf.subarray(-1024).includes("%%EOF"),
        "Invalid or oversized PDF",
      );
    fs.writeFileSync(dir + "/" + x, buf);
    if (m === "video/mp4")
      try {
        check(
          execFileSync(
            "ffprobe",
            [
              "-v",
              "error",
              "-protocol_whitelist",
              "file",
              "-f",
              "mov",
              "-select_streams",
              "v:0",
              "-show_entries",
              "stream=codec_name",
              dir + "/" + x,
            ],
            { timeout: 15000 },
          ).includes("h264"),
        );
      } catch {
        fs.unlinkSync(dir + "/" + x);
        throw Error("Expected H.264 MP4 and installed ffprobe");
      }
    run(
      "insert into media values(?,?,?,?,?)",
      x,
      path.basename(req.file.originalname),
      req.body.brand || "",
      m,
      Date.now(),
    );
    audit(req.u.email, "Uploaded · " + req.file.originalname);
    res.json({ id: x });
  },
);
app.post("/api/:op", async (req, res) => {
  let { op } = req.params,
    b = req.body,
    x = b.id || id(),
    u = req.u,
    email = u.email;
  if (op === "logout") run("delete from sessions where s=?", req.sid);
  else if (op === "zone") {
    new Intl.DateTimeFormat("en", { timeZone: b.zone });
    run("update users set zone=? where email=?", b.zone, email);
  } else if (op === "save") saveBatch(b, u);
  else {
    owner(req);
    switch (op) {
      case "meta-setup": {
        configureMeta(b.appId, b.secret);
        audit(email, "Updated Meta app settings");
        return res.json({});
      }
      case "connect": {
        let s = id();
        run("update sessions set state=? where s=?", sign(b.p + s), req.sid);
        return res.json({ url: authorize(b.p, s) });
      }
      case "invite":
        user(b.email, b.password, "editor");
        break;
      case "brand":
        check(b.name.trim() && /^#[a-f0-9]{6}$/i.test(b.color));
        run(
          "insert or replace into brands values(?,?,?,?,?)",
          x,
          b.name,
          b.color,
          b.description || "",
          b.logo || "",
        );
        break;
      case "manual":
        check(
          b.name.trim() &&
            ["Facebook", "LinkedIn", "Instagram"].includes(b.platform),
        );
        run(
          "insert into accounts values(?,?,?,?,null,null,null,'Manual')",
          x,
          b.name,
          b.platform,
          b.brand || "",
        );
        break;
      case "assign":
        run("update accounts set brand=? where id=?", b.brand, x);
        break;
      case "disconnect":
        run(
          "update accounts set grantData=null,mode='Disconnected' where id=?",
          x,
        );
        break;
      case "remove":
        check(
          !one("select 1 from jobs,json_each(files) where value=?", x) &&
            !one("select 1 from brands where logo=?", x),
          "Still in use",
        );
        if (run("delete from media where id=?", x).changes)
          fs.unlinkSync(dir + "/" + x);
        break;
      case "delete":
        check(
          run(
            "delete from jobs where id=? and updated=? and status not in ('Publishing','Published')",
            x,
            b.updated,
          ).changes,
          "Reload first",
        );
        break;
      case "metrics": {
        let j = one("select * from jobs where id=? and status='Published'", x);
        check(j);
        run(
          "update jobs set metrics=? where id=?",
          JSON.stringify(await metrics(j)),
          x,
        );
        break;
      }
      default:
        throw Error("Unknown action");
    }
    audit(email, op + " · " + (b.name || x));
  }
  res.json({});
});
app.use((e, req, res, next) => res.status(400).type("text").send(e.message));
app.listen(new URL(origin).port || 4173, env.HOST || "127.0.0.1");
