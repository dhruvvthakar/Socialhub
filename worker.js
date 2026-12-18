import { run, one, tx, audit, check, env } from "./db.js";
import { publish } from "./networks.js";
import { pathToFileURL } from "node:url";
export async function tick(send = publish) {
  let now = Date.now();
  let j = tx(() => {
    run(
      "update jobs set status='Action Required',error='Worker interrupted. Check network before retrying.' where status='Publishing' and updated<?",
      now - 3600000,
    );
    return one(
      "update jobs set status='Publishing',updated=?,tries=tries+1 where id=(select id from jobs where status in ('Scheduled','Approved') and due<=? order by due limit 1) returning *",
      now,
      now,
    );
  });
  if (!j) return false;
  let committed = false,
    status = "Published",
    error = "",
    remote = "",
    url = "",
    due = j.due;
  try {
    [remote, url] = await send(j, () => {
      committed = true;
    });
    check(remote, "No confirmation ID returned");
  } catch (e) {
    error = e.message;
    status =
      (e.limited && j.tries < 5) || (!committed && e.code >= 500 && j.tries < 4)
        ? "Scheduled"
        : (committed && !e.code) ||
            e.code >= 500 ||
            /manual|reconnect|authorization/i.test(error) ||
            [401, 403].includes(e.code)
          ? "Action Required"
          : "Failed";
    if (status === "Scheduled")
      due = Date.now() + 1000 * Math.max(e.wait || 0, 30 * 2 ** j.tries);
    remote = url = "";
  }
  tx(() => {
    if (
      run(
        "update jobs set status=?,error=?,remote=?,url=?,updated=?,due=? where id=? and status='Publishing' and updated=?",
        status,
        error,
        remote,
        url,
        Date.now(),
        due,
        j.id,
        now,
      ).changes
    )
      audit("worker", status + " · " + j.name, j.id);
  });
  if (
    ["Action Required", "Failed"].includes(status) &&
    env.ALERT_URL?.startsWith("https://")
  ) {
    try {
      const result = await fetch(env.ALERT_URL, {
        method: "POST",
        signal: AbortSignal.timeout(6000),
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: status + " · " + j.platform + " · " + j.name + " · " + j.id,
        }),
      });
      check(result.ok);
    } catch {
      audit("worker", "Notification failed", j.id);
    }
  }
  return true;
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  function beat() {
    tx(() => {
      run("delete from health");
      run("insert into health values(?)", Date.now());
    });
  }
  beat();
  setInterval(beat, 10000);
  async function loop() {
    for (;;) if (!(await tick())) await new Promise((r) => setTimeout(r, 2000));
  }
  await Promise.all([loop(), loop()]);
}
