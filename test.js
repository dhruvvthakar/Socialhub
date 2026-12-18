import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
delete process.env.ALERT_URL;
process.env.ORIGIN = "https://relay.example";
process.env.META_ID = "test";
process.env.META_SECRET = "test";
process.env.LI_ID = "test";
process.env.LI_SECRET = "test";
process.env.DATA = fs.mkdtempSync(os.tmpdir() + "/relay-");
const { saveBatch, db, one, all, run, id, seal, open, user, verify } =
  await import("./db.js");
const { tick } = await import("./worker.js");
const owner = { email: "owner@example.net", role: "owner" },
  editor = { ...owner, role: "editor" };
let row = (account, due = Date.now()) => ({
  account,
  caption: "Content",
  files: [],
  due,
  status: "Scheduled",
});
for (let i = 0; i < 25; i++)
  run(
    "insert into accounts values(?,?,'LinkedIn','brand',null,null,null,'Manual')",
    String(i),
    "Page " + i,
  );
test("password and authenticated encryption", () => {
  user(owner.email, "example1234567", "owner");
  assert(verify(one("select * from users"), "example1234567"));
  let grant = seal({ token: "private" });
  assert.equal(open(grant).token, "private");
  assert.throws(() => open(grant.slice(5)));
});
test("editor cannot schedule, batch rollback, repeated key and 25 independent destinations", async () => {
  let batch = {
    key: id(),
    rows: Array.from({ length: 25 }, (_, i) => row(String(i))),
  };
  assert.throws(() => saveBatch(batch, editor));
  assert.throws(() =>
    saveBatch({ ...batch, rows: [row("1"), row("missing")] }, owner),
  );
  saveBatch(batch, owner);
  saveBatch(batch, owner);
  assert.equal(all("select * from jobs").length, 25);
  await Promise.all(Array.from({ length: 30 }, () => tick()));
  assert.equal(
    all("select * from jobs where status='Action Required' and tries=1").length,
    25,
  );
});
test("calendar revision invalidates stale changes and cancellation blocks claims", async () => {
  let due = Date.now() + 50000;
  saveBatch({ key: id(), rows: [row("1", due)] }, owner);
  let j = one("select * from jobs where due=?", due);
  let edit = { ...row("1", due + 10000), job: j.id, version: j.updated };
  await new Promise((r) => setTimeout(r, 5));
  saveBatch({ key: id(), rows: [edit] }, owner);
  assert.throws(() => saveBatch({ key: id(), rows: [edit] }, owner));
  assert.equal(await tick(), false);
  saveBatch(
    {
      key: id(),
      rows: [
        {
          ...edit,
          version: one("select updated from jobs where id=?", j.id).updated,
          status: "Cancelled",
          due: 1,
        },
      ],
    },
    owner,
  );
  assert.equal(await tick(), false);
});
test("ambiguous response never automatically retried, 429 deferred, confirmed delivery isolated", async () => {
  saveBatch({ key: id(), rows: ["1", "2", "3"].map((x) => row(x)) }, owner);
  let fake = async (j, commit) => {
    commit();
    if (j.account === "1") throw Error("timeout");
    if (j.account === "2")
      throw Object.assign(Error("rate limit"), { limited: true, code: 429 });
    return ["test-id", ""];
  };
  await Promise.all([tick(fake), tick(fake), tick(fake)]);
  assert.equal(
    one("select status from jobs where error='timeout'").status,
    "Action Required",
  );
  assert(one("select due from jobs where error='rate limit'").due > Date.now());
  assert.equal(
    one("select status from jobs where remote='test-id'").status,
    "Published",
  );
  assert.equal(await tick(), false);
});
test.after(() => {
  db.close();
  fs.rmSync(process.env.DATA, { recursive: true });
});
test("offline OAuth discovery and publish requests for all three providers", async (t) => {
  const { discover, publish } = await import("./networks.js");
  const calls = [];
  t.mock.method(globalThis, "fetch", async (url, options) => {
    let u = new URL(url);
    calls.push([u.pathname, options.body]);
    let reply = (b) => Response.json(b);
    if (
      u.pathname.endsWith("/access_token") ||
      u.pathname.endsWith("/accessToken")
    )
      return reply({ access_token: "unit", expires_in: 3600 });
    if (u.pathname.endsWith("/me/accounts"))
      return reply({
        data: [
          {
            id: "12",
            name: "Test",
            access_token: "unit",
            tasks: ["CREATE_CONTENT"],
            instagram_business_account: { id: "45", username: "test" },
          },
        ],
      });
    if (u.pathname.endsWith("/organizationAcls"))
      return reply({ elements: [{ organization: "urn:li:organization:56" }] });
    if (u.pathname.endsWith("/organizations/56"))
      return reply({ localizedName: "Company" });
    if (u.pathname.endsWith("/posts"))
      return new Response("", {
        status: 201,
        headers: { "x-restli-id": "urn:li:share:123" },
      });
    if (u.pathname.endsWith("/feed")) return reply({ id: "fb-post" });
    if (u.pathname.endsWith("/content_publishing_limit"))
      return reply({ data: [] });
    if (u.pathname.endsWith("/media")) return reply({ id: "container" });
    if (u.pathname.endsWith("/container"))
      return reply({ status_code: "FINISHED" });
    if (u.pathname.endsWith("/media_publish")) return reply({ id: "ig-post" });
    if (u.pathname.endsWith("/ig-post"))
      return reply({ permalink: "https://example.org" });
    throw Error("Unexpected request " + u.pathname);
  });
  await discover("meta", "code", owner.email);
  await discover("linkedin", "code", owner.email);
  run("insert into media values('pic','image','','image/jpeg',0)");
  const pages = all("select * from accounts where mode='Connected'");
  assert.equal(pages.length, 3);
  for (let a of pages) {
    let [remote] = await publish(
      {
        account: a.id,
        platform: a.platform,
        caption: "Test",
        files: a.platform === "Instagram" ? '["pic"]' : "[]",
      },
      () => {},
    );
    assert(remote);
  }
  assert.match(
    calls.find(([p]) => p.endsWith("/media"))[1].get("image_url"),
    /^https:\/\/relay.example\/asset\/pic\?exp=.*&sig=/,
  );
  assert.equal(
    JSON.parse(calls.find(([p]) => p.endsWith("/posts"))[1]).author,
    "urn:li:organization:56",
  );
});

test("private deployment blocks missing configuration and invalid access", async (t) => {
  const guard = (await import("./netlify/edge-functions/private.js")).default;
  let password = "";
  globalThis.Netlify = { env: { get: () => password } };
  t.after(() => delete globalThis.Netlify);
  const request = (auth = "") =>
    guard(
      new Request("https://example.org/state", {
        headers: { Authorization: auth },
      }),
      {},
    );
  assert.equal((await request()).status, 403);
  password = "only-used-during-local-tests";
  assert.equal((await request("Basic invalid")).status, 401);
  assert.deepEqual(
    await (await request("Basic " + btoa("owner:" + password))).json(),
    { preview: true },
  );
});
