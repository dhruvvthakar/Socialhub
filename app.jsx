import React, { useState as state, useEffect } from "react";
import { createRoot } from "react-dom/client";
import { DateTime as DT } from "luxon";
import {
  Layers,
  LayoutDashboard,
  Boxes,
  Users,
  CalendarDays,
  ListOrdered,
  Images,
  ChartNoAxesCombined,
  Settings,
  Plus,
  ChevronLeft,
  ChevronRight,
  Clock3,
  CheckCheck,
  FilePenLine,
  CircleAlert,
  Send,
  CloudUpload,
  LogOut,
  X,
  ArrowRight,
  CalendarPlus,
  History,
  Menu,
  Bell,
  Copy,
  Pencil,
  Camera,
  Check,
  Inbox,
} from "lucide-react";
import "@fontsource-variable/inter/index.css";
import "./style.css";
const pages = [
    "Dashboard",
    "Brands",
    "Social accounts",
    "Content calendar",
    "Publishing queue",
    "Bulk scheduling",
    "Media library",
    "Post history",
    "Analytics",
    "Settings",
  ],
  icons = [
    LayoutDashboard,
    Boxes,
    Users,
    CalendarDays,
    ListOrdered,
    CalendarPlus,
    Images,
    History,
    ChartNoAxesCombined,
    Settings,
  ],
  nets = ["Instagram", "Facebook", "LinkedIn"],
  statuses = [
    "Draft",
    "Pending Approval",
    "Approved",
    "Scheduled",
    "Publishing",
    "Published",
    "Failed",
    "Action Required",
    "Cancelled",
  ],
  uid = () => crypto.randomUUID();
const api = async (op, data) => {
  let r = await fetch(
    op.startsWith("/") ? op : "/api/" + op,
    data
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(data),
        }
      : {},
  );
  if (!r.ok) throw Error(await r.text());
  return r.json();
};
function Logo() {
  return (
    <h2 className="logo">
      <i>
        <Layers size={22} />
      </i>
      soicalhub
    </h2>
  );
}
function Net({ n }) {
  return (
    <i title={n} className={"net " + n}>
      {n === nets[0] ? <Camera size={15} /> : n === nets[1] ? "f" : "in"}
    </i>
  );
}
function Select({ value, set, list, label }) {
  return (
    <select
      aria-label={label || "Select"}
      value={value}
      onChange={(e) => set(e.target.value)}
    >
      {label && <option value="">{label}</option>}
      {list.map((v) => (
        <option key={v.id || v} value={v.id || v}>
          {v.name || v}
        </option>
      ))}
    </select>
  );
}
function Empty({ children }) {
  return (
    <center>
      <Inbox />
      {children}
    </center>
  );
}
function MetaPortal({ d, act, submit, settings = false, go }) {
  const [editing, setEditing] = state(false);
  const callback = location.origin + "/callback/meta";
  return (
    <section className="metaPortal">
      <div className="row">
        <Net n="Facebook" />
        <Net n="Instagram" />
        <h3>Facebook & Instagram</h3>
      </div>
      <p>
        Sign in on Facebook and choose the Pages you manage. soicalhub imports
        eligible Pages and their linked Instagram professional accounts.
      </p>
      {!settings ? (
        d.meta ? (
          <button
            className="facebookLogin"
            onClick={() => submit("connect", { p: "meta" })}
          >
            Continue with Facebook <ArrowRight />
          </button>
        ) : (
          <>
            <p>Facebook login is waiting for one-time workspace setup.</p>
            <button onClick={() => go(pages[9])}>
              Open connection settings <ArrowRight />
            </button>
          </>
        )
      ) : d.meta && !editing ? (
        <>
          {d.metaSetup && (
            <button onClick={() => setEditing(true)}>
              Update Meta app settings
            </button>
          )}
        </>
      ) : d.metaSetup ? (
        <form
          autoComplete="off"
          onSubmit={(e) => {
            e.preventDefault();
            const form = e.currentTarget;
            const values = Object.fromEntries(new FormData(form));
            act(async () => {
              await api("meta-setup", values);
              form.reset();
              setEditing(false);
              go(pages[2]);
            });
          }}
        >
          <b>One-time setup for the workspace owner</b>
          <p>
            Open{" "}
            <a
              href="https://developers.facebook.com/apps/"
              target="_blank"
              rel="noreferrer"
            >
              Meta for Developers ↗
            </a>{" "}
            and choose your app → App settings → Basic. Enter the app
            credentials below. Never enter your Facebook password here.
          </p>
          <label>
            Meta App ID
            <input
              name="appId"
              required
              inputMode="numeric"
              pattern="[0-9]{5,30}"
              placeholder="App ID"
            />
          </label>
          <label>
            Meta App Secret
            <input
              name="secret"
              required
              type="password"
              autoComplete="new-password"
              minLength={16}
              placeholder="App Secret"
            />
          </label>
          <p>Facebook Login callback</p>
          <code>{callback}</code>
          <p>
            The app secret is encrypted on this server. If Meta requires HTTPS,
            this local callback will need a secure address.
          </p>
          <button className="facebookLogin">
            Save Meta settings <ArrowRight />
          </button>
          {editing && (
            <button type="button" onClick={() => setEditing(false)}>
              Cancel
            </button>
          )}
        </form>
      ) : (
        <p>Ask your workspace owner to configure Meta access.</p>
      )}
    </section>
  );
}
function App() {
  let [d, D] = state({}),
    [page, P] = state(decodeURIComponent(location.hash.slice(1)) || pages[0]),
    [brand, B] = state(""),
    [net, N] = state(""),
    [status, S] = state(""),
    [search, Q] = state(""),
    [modal, M] = state(""),
    [item, I] = state({}),
    [tab, T] = state("Default"),
    [view, V] = state("Month"),
    [date, A] = state(""),
    [error, E] = state(""),
    [busy, W] = state(false),
    [progress, G] = state(""),
    [menu, U] = state(false),
    [range, R] = state(""),
    [end, H] = state(""),
    [acct, F] = state(""),
    [type, Y] = state(""),
    [period, L] = state("");
  async function load() {
    D({ ...(await api("/state")), ready: true });
  }
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const result = params.get("connection");
    if (result) {
      const messages = {
        expired: "Login expired. Start the connection again.",
        cancelled: "Authorization cancelled. No accounts added.",
        empty: "No eligible Pages found. Check Page roles and permissions.",
        failed:
          "Connection failed. Verify app credentials, callback and permissions.",
      };
      if (messages[result]) E(messages[result]);
      history.replaceState(null, "", "/#Social%20accounts");
    }
    load().catch((e) => E(e.message));
    let timer = setInterval(
      () => load().catch(() => E("Server unreachable")),
      12000,
    );
    return () => clearInterval(timer);
  }, []);
  async function act(f) {
    if (busy) return;
    W(true);
    E("");
    try {
      await f();
      await load();
    } catch (e) {
      E(e.message);
    } finally {
      W(false);
      G("");
    }
  }
  function go(p) {
    P(p);
    location.hash = encodeURIComponent(p);
    M("");
    S("");
    N("");
    Q("");
    U(false);
    E("");
    L("");
    F("");
    R("");
    H("");
  }
  function open(m, o = {}) {
    M(m);
    I(o);
    T("Default");
    E("");
  }
  function change(o) {
    I({ ...item, ...o });
  }
  function submit(op, data = item) {
    act(async () => {
      let r = await api(op, data);
      if (r.url) location.assign(r.url);
      M("");
      I({});
    });
  }
  let toast = error && (
    <button className="toast" onClick={() => E("")}>
      {error}
      <X />
    </button>
  );
  if (!d.ready) return toast || <Logo />;
  if (d.preview)
    return (
      <div className="login">
        <article>
          <Logo />
          <div>
            <small>PRIVATE PREVIEW</small>
            <h1>
              One calendar.
              <br />
              Every brand.
            </h1>
          </div>
        </article>
        <form>
          <h2>Cloud workspace pending</h2>
          <p>
            The interface is deployed. Your accounts, media and scheduler remain
            on your Mac. Use the local workspace until the hosted API is
            connected.
          </p>
        </form>
      </div>
    );
  if (!d.email)
    return (
      <div className="login">
        <article>
          <Logo />
          <div>
            <small>YOUR SOCIAL WORKSPACE</small>
            <h1>
              One calendar.
              <br />
              Every brand.
            </h1>
            <p>
              Plan, schedule and track your posts across Instagram, Facebook and
              LinkedIn.
            </p>
          </div>
        </article>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const form = new FormData(e.target);
            act(async () => {
              await api("/login", {
                email: form.get("email"),
                password: form.get("password"),
              });
              if (form.has("social")) go(pages[2]);
            });
          }}
        >
          <h2>{d.setup ? "Create your workspace" : "Welcome back"}</h2>
          <p>
            {d.setup
              ? "Set up the owner account for this installation."
              : "Sign in to your soicalhub workspace."}
          </p>
          Email address
          <input
            type="email"
            required
            name="email"
            placeholder="you@company.com"
          />
          Password
          <input
            required
            name="password"
            type="password"
            minLength="12"
            placeholder="At least 12 characters"
          />
          {!d.setup && (
            <label className="socialNext">
              <input
                type="checkbox"
                name="social"
                defaultChecked={page === pages[2]}
              />{" "}
              Connect Facebook & Instagram after sign-in
            </label>
          )}
          <button disabled={busy} className="primary">
            {d.setup ? "Create workspace" : "Sign in"} <ArrowRight />
          </button>
        </form>
        {toast}
      </div>
    );
  const { accounts, brands, jobs, media, zone } = d,
    owner = d.role === "owner",
    dt = (x) => DT.fromMillis(x, { zone }),
    now = DT.now().setZone(zone),
    day = (x) => DT.fromISO(x, { zone }),
    focus = date ? day(date) : now,
    fmt = (x) => dt(x).toFormat("dd LLL yyyy · HH:mm"),
    local = (x) => x.toFormat("yyyy-MM-dd'T'HH:mm"),
    bn = (x) => brands.find((a) => a.id === x)?.name || "Unassigned",
    find = (x) => media.find((a) => a.id === x),
    match = (a) =>
      (!brand || a.brand === brand) && (!net || a.platform === net),
    filtered = accounts.filter(match),
    connected = filtered.filter((a) => a.mode === "Connected"),
    posts = jobs.filter(match),
    pending = (j) => ["Scheduled", "Approved"].includes(j.status),
    failed = (j) => ["Failed", "Action Required"].includes(j.status),
    published = posts.filter((j) => j.status === "Published"),
    issues = posts.filter(failed),
    rows = posts.filter(
      (j) =>
        (!status ||
          (status === "Needs attention"
            ? failed(j)
            : status === "Upcoming"
              ? pending(j)
              : j.status === status)) &&
        (!acct || j.account === acct) &&
        (!range || j.due >= day(range).toMillis()) &&
        (!end || j.due <= day(end).endOf("day").toMillis()) &&
        (!period || dt(j.due).hasSame(now, period)) &&
        (j.caption + j.name + bn(j.brand))
          .toLowerCase()
          .includes(search.toLowerCase()),
    );
  const brandSelect = (
      <Select list={brands} label="All brands" value={brand} set={B} />
    ),
    platform = <Select list={nets} label="All platforms" value={net} set={N} />,
    filters = (
      <div className="row">
        {platform}
        <Select
          label="All statuses"
          value={status}
          set={S}
          list={[...statuses, "Needs attention", "Upcoming"]}
        />
        <input
          placeholder="Search posts…"
          value={search}
          onChange={(e) => Q(e.target.value)}
        />
      </div>
    );
  function file(x, large = false) {
    let m = find(x);
    return !m ? (
      <i className="placeholder">
        <FilePenLine />
      </i>
    ) : m.type === "application/pdf" ? (
      <a href={"/file/" + x} target="_blank" rel="noreferrer">
        PDF
      </a>
    ) : m.type === "video/mp4" ? (
      <video
        className={large ? "big" : ""}
        src={"/file/" + x}
        controls={large}
      />
    ) : (
      <img className={large ? "big" : ""} alt={m.name} src={"/file/" + x} />
    );
  }
  function upload(done) {
    async function send(files) {
      let ids = [];
      for (let f of files) {
        let form = new FormData();
        form.append("brand", brand);
        form.append("file", f);
        ids.push(
          await new Promise((resolve, reject) => {
            let xhr = new XMLHttpRequest();
            xhr.open("POST", "/upload");
            xhr.upload.onprogress = (e) =>
              G(f.name + " " + Math.round((e.loaded / e.total) * 100) + "%");
            xhr.onload = () =>
              xhr.status === 200
                ? resolve(JSON.parse(xhr.responseText).id)
                : reject(Error(xhr.responseText));
            xhr.onerror = () => reject(Error("Upload failed"));
            xhr.send(form);
          }),
        );
      }
      await load();
      done?.(ids);
    }
    return (
      <label
        className="drop"
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          act(() => send(e.dataTransfer.files));
        }}
      >
        <CloudUpload />
        {progress || "Drop media here or browse"}
        <input
          hidden
          multiple
          type="file"
          accept=".jpg,.jpeg,.png,.mp4,.pdf"
          onChange={(e) => {
            let f = [...e.target.files];
            e.target.value = "";
            act(() => send(f));
          }}
        />
      </label>
    );
  }
  function create(j, duplicate = false, time = now.plus({ hours: 1 })) {
    open("Create post", {
      key: uid(),
      job: duplicate ? null : j?.id,
      version: j?.updated,
      ids: j
        ? [j.account]
        : accounts
            .filter((a) => brand && match(a) && a.mode !== "Disconnected")
            .map((a) => a.id),
      when: local(j && !duplicate ? dt(j.due) : time),
      Default: { caption: j?.caption || "", files: j?.files || [] },
      b: brand,
      n: net,
    });
  }
  function line(j) {
    return (
      <div key={j.id} className="line" onClick={() => open("Post details", j)}>
        {file(j.files[0])}
        <div className="grow">
          <b>
            <Net n={j.platform} /> {j.name} · {bn(j.brand)}
          </b>
          <p>{j.caption || "Media post"}</p>
        </div>
        <span>{fmt(j.due)}</span>
        <em className={j.status.split(" ")[0]}>{j.status}</em>
      </div>
    );
  }
  function account(a) {
    let b = brands.find((z) => z.id === a.brand);
    return (
      <div key={a.id} className="line">
        {b?.logo ? (
          file(b.logo)
        ) : (
          <i className="avatar" style={{ background: b?.color }}>
            {a.name[0]}
          </i>
        )}
        <div className="grow">
          <b>
            <Net n={a.platform} /> {a.name}
          </b>
          <p>
            {a.platform} · {bn(a.brand)}
          </p>
        </div>
        <span>{a.sync ? "Synced " + fmt(a.sync) : "No sync"}</span>
        <em className={a.mode}>{a.mode}</em>
        {owner && (
          <button onClick={() => open("Manage account", a)}>
            <Pencil />
          </button>
        )}
      </div>
    );
  }
  function stats(data) {
    return (
      <div className="stats">
        {data.map(([label, num, Icon, p, s], i) => (
          <button
            key={label}
            onClick={() => {
              go(p);
              S(s || "");
            }}
          >
            <i>
              <Icon />
            </i>
            {label}
            <strong>{num}</strong>
          </button>
        ))}
      </div>
    );
  }
  function calendar() {
    let start =
        view === "Month"
          ? focus.startOf("month").startOf("week")
          : view === "Week"
            ? focus.startOf("week")
            : focus,
      step = (k) =>
        A(focus.plus({ [view.toLowerCase() + "s"]: k }).toISODate());
    return (
      <section>
        <div className="row">
          <h3>
            {focus.toFormat(view === "Day" ? "dd LLLL yyyy" : "LLLL yyyy")}
          </h3>
          <button onClick={() => step(-1)}>
            <ChevronLeft />
          </button>
          <button onClick={() => A("")}>Today</button>
          <button onClick={() => step(1)}>
            <ChevronRight />
          </button>
          <div className="grow" />
          {["Month", "Week", "Day", "List"].map((x) => (
            <button
              key={x}
              className={view === x ? "on" : ""}
              onClick={() => V(x)}
            >
              {x}
            </button>
          ))}
        </div>
        {view === "List" ? (
          rows.map(line)
        ) : (
          <div className="scroll">
            <div className={"calendar " + view}>
              {view !== "Day" &&
                "Mon Tue Wed Thu Fri Sat Sun"
                  .split(" ")
                  .map((n) => <b key={n}>{n}</b>)}
              {Array.from(
                { length: view === "Month" ? 42 : view === "Week" ? 7 : 1 },
                (_, i) => {
                  let t = start.plus({ days: i });
                  return (
                    <div
                      key={i}
                      className={
                        t.hasSame(now, "day")
                          ? "today"
                          : view === "Month" && t.month !== focus.month
                            ? "muted"
                            : ""
                      }
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={(e) => {
                        let j = jobs.find(
                          (j) => j.id === e.dataTransfer.getData("text"),
                        );
                        if (j && pending(j)) {
                          let due = t
                            .set({
                              hour: dt(j.due).hour,
                              minute: dt(j.due).minute,
                              second: 0,
                              millisecond: 0,
                            })
                            .toMillis();
                          if (due > Date.now())
                            submit("save", {
                              key: uid(),
                              rows: [
                                { ...j, job: j.id, version: j.updated, due },
                              ],
                            });
                          else E("Choose a future date");
                        }
                      }}
                    >
                      <button
                        onClick={() =>
                          create(null, false, t.set({ hour: 10, minute: 0 }))
                        }
                      >
                        {t.day}
                        <Plus />
                      </button>
                      {rows
                        .filter((j) => dt(j.due).hasSame(t, "day"))
                        .map((j) => (
                          <button
                            className="event"
                            key={j.id}
                            draggable={owner && pending(j)}
                            onDragStart={(e) =>
                              e.dataTransfer.setData("text", j.id)
                            }
                            onClick={() => open("Post details", j)}
                          >
                            <Net n={j.platform} />
                            {dt(j.due).toFormat("HH:mm")}{" "}
                            {j.files.length > 0 && file(j.files[0])}
                            <br />
                            {bn(j.brand)} · {j.name}
                            <br />
                            {j.status}
                          </button>
                        ))}
                    </div>
                  );
                },
              )}
            </div>
          </div>
        )}
      </section>
    );
  }
  function composer() {
    let selected = accounts.filter((a) => item.ids.includes(a.id)),
      choices = accounts.filter(
        (a) =>
          (!item.b || item.b === a.brand) &&
          (!item.n || item.n === a.platform) &&
          a.mode !== "Disconnected",
      ),
      tabs = ["Default", ...new Set(selected.map((a) => a.platform))],
      v = item[tab] || item.Default,
      set = (o) => change({ [tab]: { ...v, ...o } });
    function save(status, immediate = false) {
      let chosen = day(item.when);
      if (
        !immediate &&
        (!chosen.isValid ||
          local(chosen) !== item.when ||
          chosen.getPossibleOffsets().length > 1)
      )
        return E("Choose a valid, unambiguous local time");
      let due = immediate ? Date.now() : chosen.toMillis();
      if (
        !immediate &&
        ["Scheduled", "Approved"].includes(status) &&
        !(due > Date.now())
      )
        return E("Choose a future date and time");
      submit("save", {
        key: item.key,
        rows: selected.map((a) => ({
          ...(item[a.platform] || item.Default),
          account: a.id,
          job: item.job,
          version: item.version,
          due,
          status,
        })),
      });
    }
    return (
      <>
        <h4>Destinations · {selected.length} selected</h4>
        {!item.job && (
          <>
            <div className="row">
              <Select
                list={brands}
                label="All brands"
                value={item.b}
                set={(b) => change({ b })}
              />
              <Select
                list={nets}
                label="All platforms"
                value={item.n}
                set={(n) => change({ n })}
              />
              <button
                onClick={() =>
                  change({
                    ids: [
                      ...new Set([...item.ids, ...choices.map((a) => a.id)]),
                    ],
                  })
                }
              >
                Select all shown
              </button>
              <button onClick={() => change({ ids: [] })}>Clear</button>
            </div>
            <div className="picker">
              {choices.map((a) => (
                <button
                  className={item.ids.includes(a.id) ? "on" : ""}
                  key={a.id}
                  onClick={() =>
                    change({
                      ids: item.ids.includes(a.id)
                        ? item.ids.filter((x) => x !== a.id)
                        : [...item.ids, a.id],
                    })
                  }
                >
                  <Net n={a.platform} />
                  {a.name}
                  {item.ids.includes(a.id) && <Check />}
                </button>
              ))}
              {!choices.length && (
                <button onClick={() => go(pages[2])}>
                  Manage social accounts <ArrowRight />
                </button>
              )}
            </div>
          </>
        )}
        <p>
          {selected
            .map(
              (a) =>
                bn(a.brand) +
                " / " +
                a.name +
                " (" +
                a.platform +
                " · " +
                a.mode +
                ")",
            )
            .join(", ")}
        </p>
        <div className="row">
          {tabs.map((t) => (
            <button
              key={t}
              className={tab === t ? "on" : ""}
              onClick={() => T(t)}
            >
              {t}
            </button>
          ))}
          {tab !== "Default" && (
            <button onClick={() => change({ [tab]: null })}>
              Reset to default
            </button>
          )}
        </div>
        <textarea
          placeholder="Write a caption, add links and #hashtags…"
          value={v.caption}
          onChange={(e) => set({ caption: e.target.value })}
        />
        <div className="row">
          {["✨", "🔥", "🙌", "💙", "#", "https://"].map((x) => (
            <button key={x} onClick={() => set({ caption: v.caption + x })}>
              {x}
            </button>
          ))}
          <span>{[...v.caption].length} characters</span>
        </div>
        <div className="picker">
          {v.files.map((x, i) => (
            <button
              key={x}
              onClick={() => set({ files: v.files.filter((y) => y !== x) })}
            >
              {i + 1}
              {file(x)}
              <X />
            </button>
          ))}
        </div>
        {upload((ids) => set({ files: [...v.files, ...ids] }))}
        <details>
          <summary>Choose from media library</summary>
          <div className="picker">
            {media
              .filter((m) => !v.files.includes(m.id))
              .map((m) => (
                <button
                  key={m.id}
                  onClick={() => set({ files: [...v.files, m.id] })}
                >
                  {file(m.id)}
                  {m.name}
                </button>
              ))}
          </div>
        </details>
        <details>
          <summary>Preview all destinations</summary>
          {selected.map((a) => {
            let c = item[a.platform] || item.Default;
            return (
              <section key={a.id}>
                <Net n={a.platform} /> {a.name}
                <pre>{c.caption}</pre>
                {c.files.map((x) => file(x, true))}
              </section>
            );
          })}
        </details>
        <h4>Publish time · {zone}</h4>
        <input
          type="datetime-local"
          value={item.when}
          onChange={(e) => change({ when: e.target.value })}
        />
        <div className="row foot">
          <button onClick={() => save("Draft")}>Save draft</button>
          <button onClick={() => save("Pending Approval")}>
            Request approval
          </button>
          {owner && (
            <>
              <button
                onClick={() =>
                  confirm(
                    "Dispatch to " + selected.length + " destinations now?",
                  ) && save("Scheduled", true)
                }
              >
                Publish now
              </button>
              <button className="primary" onClick={() => save("Scheduled")}>
                <Clock3 /> Schedule
              </button>
            </>
          )}
        </div>
      </>
    );
  }
  function details(j) {
    let update = (status, due = j.due) =>
      submit("save", {
        key: uid(),
        rows: [{ ...j, status, due, job: j.id, version: j.updated }],
      });
    return (
      <>
        <h3>
          <Net n={j.platform} /> {j.name} · {bn(j.brand)}
        </h3>
        {fmt(j.due)} · {j.status} · {j.tries} attempts<pre>{j.caption}</pre>
        {j.files.map((x) => file(x, true))}
        <p className="red">{j.error}</p>
        <p>Last update · {fmt(j.updated)}</p>
        {j.remote && (
          <p>
            Provider ID {j.remote} ·{" "}
            <a href={j.url} target="_blank" rel="noreferrer">
              Open post
            </a>
          </p>
        )}
        {(failed(j) ||
          accounts.find((a) => a.id === j.account)?.mode === "Manual") && (
          <section>
            <b>Manual publishing</b>
            <p>
              Cancel any pending delivery first. Check the destination for an
              existing post, download each attachment and paste your caption on
              the correct Page.
            </p>
            <div className="row">
              <button onClick={() => navigator.clipboard.writeText(j.caption)}>
                Copy caption
              </button>
              {j.files.map((x, i) => (
                <a href={"/file/" + x} download={find(x)?.name}>
                  File {i + 1}
                </a>
              ))}
              <a
                href={"https://www." + j.platform.toLowerCase() + ".com/"}
                target="_blank"
                rel="noreferrer"
              >
                Open {j.platform}
              </a>
            </div>
          </section>
        )}
        <div className="row foot">
          <button onClick={() => create(j, true)}>
            <Copy /> Duplicate
          </button>
          {!["Publishing", "Published"].includes(j.status) && (
            <>
              <button onClick={() => create(j)}>Edit / reschedule</button>
              {owner && (
                <>
                  {pending(j) && (
                    <button onClick={() => update("Cancelled")}>
                      Cancel delivery
                    </button>
                  )}
                  {j.status === "Pending Approval" && (
                    <button
                      className="primary"
                      onClick={() =>
                        confirm(
                          "Approve delivery at the chosen time or immediately if overdue?",
                        ) && update("Approved")
                      }
                    >
                      Approve
                    </button>
                  )}
                  {failed(j) && (
                    <button
                      onClick={() =>
                        confirm("Verified no post exists? Retry now?") &&
                        update("Scheduled", Date.now())
                      }
                    >
                      Retry
                    </button>
                  )}
                  <button
                    onClick={() =>
                      confirm("Delete this delivery?") && submit("delete", j)
                    }
                  >
                    Delete
                  </button>
                </>
              )}
            </>
          )}
        </div>
      </>
    );
  }
  function field(name, placeholder, kind = "text") {
    return (
      <input
        type={kind}
        placeholder={placeholder}
        value={item[name] || ""}
        onChange={(e) => change({ [name]: e.target.value })}
      />
    );
  }
  function bulk() {
    let batch = (item.csv || "")
      .trim()
      .split("\n")
      .filter(Boolean)
      .map((s) => {
        let [name, time, ...text] = s.split(","),
          matches = accounts.filter(
            (a) =>
              a.id === name.trim() || a.platform + ":" + a.name === name.trim(),
          ),
          due = day(time?.trim() || "").toMillis();
        return {
          account: matches.length === 1 ? matches[0].id : null,
          due,
          caption: text.join(","),
          files: item.files || [],
          status: owner ? "Scheduled" : "Pending Approval",
        };
      });
    return (
      <section>
        <h3>Review a batch</h3>
        <p>
          One delivery per line, no header. Enter Platform:Name or account ID,
          local ISO time ({zone}), then the caption. Commas in captions are
          preserved. Selected files apply to all rows.
        </p>
        <input
          type="file"
          accept=".csv,.txt"
          onChange={async (e) => {
            const f = e.target.files[0];
            if (f) change({ csv: await f.text(), key: uid() });
          }}
        />
        <textarea
          placeholder="LinkedIn:Studio,2027-01-10T09:30,Our winter collection"
          value={item.csv || ""}
          onChange={(e) => change({ csv: e.target.value, key: uid() })}
        />
        <div className="picker">
          {media.map((m) => (
            <button
              className={item.files?.includes(m.id) ? "on" : ""}
              onClick={() =>
                change({
                  key: uid(),
                  files: item.files?.includes(m.id)
                    ? item.files.filter((x) => x !== m.id)
                    : [...(item.files || []), m.id],
                })
              }
            >
              {m.name}
            </button>
          ))}
        </div>
        {batch.map((j) => (
          <p>
            {accounts.find((a) => a.id === j.account)?.name ||
              "Unknown or ambiguous account"}{" "}
            · {Number.isFinite(j.due) ? fmt(j.due) : "Invalid time"} ·{" "}
            {j.caption}
          </p>
        ))}
        <button
          className="primary"
          disabled={
            !batch.length ||
            batch.some((j) => !j.account || !(j.due > Date.now()))
          }
          onClick={() =>
            act(async () => {
              await api("save", { key: item.key || uid(), rows: batch });
              I({});
              go(pages[4]);
            })
          }
        >
          {owner ? "Schedule" : "Submit"} {batch.length} deliveries
        </button>
      </section>
    );
  }
  let p = pages.indexOf(page),
    newBrand = () => open("Brand", { color: "#5459e7" }),
    connect = () => open("Connect account", { platform: nets[0], brand }),
    upcoming = posts.filter(pending);
  return (
    <>
      <aside className={menu ? "show" : ""}>
        <Logo />
        {pages.map((name, k) => {
          let Icon = icons[k];
          return (
            <React.Fragment key={name}>
              {[0, 3, 7].includes(k) && (
                <small>
                  {k === 0 ? "WORKSPACE" : k === 3 ? "PUBLISHING" : "INSIGHTS"}
                </small>
              )}
              <button
                className={p === k ? "on" : ""}
                onClick={() => {
                  I({});
                  go(name);
                }}
              >
                <Icon />
                {name}
              </button>
            </React.Fragment>
          );
        })}
        <div className="grow" />
        <button onClick={() => submit("logout", {})}>
          <LogOut /> Sign out
        </button>
      </aside>
      <main>
        <header>
          <button className="mobile" onClick={() => U(!menu)}>
            <Menu />
          </button>
          {brandSelect}
          <div className="grow" />
          <span className="zone">{zone}</span>
          <button
            title="Delivery issues"
            onClick={() => {
              go(pages[4]);
              S("Needs attention");
              B("");
            }}
          >
            <Bell />
            {issues.length || ""}
          </button>
          <i className="avatar">{d.email[0]}</i>
        </header>
        <div className="body">
          <div className="row heading">
            <h1 className="grow">{page}</h1>
            <button className="primary" onClick={() => create()}>
              <Plus /> Create post
            </button>
          </div>
          {!d.online && (
            <p className="warn">
              Worker offline · Scheduled deliveries will wait until the worker
              starts.
            </p>
          )}
          {p === 0 && (
            <>
              {!connected.length && (
                <article className="banner">
                  <small>GET STARTED</small>
                  <h2>Bring your channels together</h2>
                  <p>Connect your first social account to start publishing.</p>
                  <button onClick={connect}>
                    Connect account <ArrowRight />
                  </button>
                </article>
              )}
              {stats([
                ["Connected accounts", connected.length, Users, pages[2]],
                ["Scheduled", upcoming.length, Clock3, pages[4], "Upcoming"],
                [
                  "Published this month",
                  published.filter((j) => dt(j.updated).hasSame(now, "month"))
                    .length,
                  CheckCheck,
                  pages[7],
                  "Published",
                ],
                [
                  "Needs attention",
                  issues.length,
                  CircleAlert,
                  pages[4],
                  "Needs attention",
                ],
              ])}
              <div className="row">
                {nets.map((n) => (
                  <span>
                    <Net n={n} /> {n}{" "}
                    <b>{connected.filter((a) => a.platform === n).length}</b>
                  </span>
                ))}
                {["Draft", "Pending Approval", "Failed"].map((s) => (
                  <button
                    onClick={() => {
                      go(pages[4]);
                      S(s);
                    }}
                  >
                    {s} · {posts.filter((j) => j.status === s).length}
                  </button>
                ))}
              </div>
              <div className="split">
                <section>
                  <div className="row">
                    <h3 className="grow">Upcoming posts</h3>
                    <button onClick={() => go(pages[3])}>
                      Calendar <ArrowRight />
                    </button>
                  </div>
                  {upcoming.length ? (
                    upcoming.slice(0, 6).map(line)
                  ) : (
                    <Empty>
                      Your schedule is clear
                      <button onClick={() => create()}>Plan a post</button>
                    </Empty>
                  )}
                </section>
                <section>
                  <h3>Recent activity</h3>
                  {d.events.slice(0, 5).map((e) => (
                    <div className="activity">
                      <b>{e.action}</b>
                      <p>{fmt(e.time)}</p>
                    </div>
                  ))}
                  {!d.events.length && <Empty>Activity will appear here</Empty>}
                </section>
              </div>
            </>
          )}
          {p === 1 && (
            <>
              <button onClick={newBrand}>
                <Plus /> New brand
              </button>
              <div className="cards">
                {brands.map((b) => (
                  <section style={{ borderTop: "4px solid " + b.color }}>
                    {b.logo && file(b.logo)}
                    <h3>{b.name}</h3>
                    <p>{b.description}</p>
                    {accounts
                      .filter((a) => a.brand === b.id)
                      .map((a) => (
                        <Net n={a.platform} />
                      ))}
                    <div className="row foot">
                      <button
                        onClick={() => {
                          B(b.id);
                          go(pages[2]);
                        }}
                      >
                        Open workspace
                      </button>
                      <button onClick={() => open("Brand", b)}>Edit</button>
                    </div>
                  </section>
                ))}
              </div>
            </>
          )}
          {p === 2 && owner && (
            <MetaPortal d={d} act={act} submit={submit} go={go} />
          )}
          {[0, 2].includes(p) && (
            <section>
              <div className="row">
                <h3 className="grow">Account overview</h3>
                {p === 2 && platform}
                <button onClick={connect}>
                  <Plus /> Connect account
                </button>
              </div>
              {filtered.length ? (
                filtered.map(account)
              ) : (
                <Empty>No accounts in this view</Empty>
              )}
            </section>
          )}
          {[3, 4, 7, 8].includes(p) && filters}
          {p === 3 && calendar()}
          {p === 4 && (
            <div className="row foot">
              {[
                ["All", ""],
                ["Today", "day"],
                ["This week", "week"],
              ].map(([l, k]) => (
                <button
                  className={period === k ? "on" : ""}
                  onClick={() => L(k)}
                >
                  {l}
                </button>
              ))}
            </div>
          )}
          {p === 5 && bulk()}
          {p === 6 && (
            <>
              {upload()}
              <div className="row">
                <input
                  placeholder="Search files"
                  value={search}
                  onChange={(e) => Q(e.target.value)}
                />
                <Select
                  list={["image", "video", "application"]}
                  label="All types"
                  value={type}
                  set={Y}
                />
              </div>
              <div className="cards">
                {media
                  .filter(
                    (m) =>
                      (!brand || m.brand === brand) &&
                      m.type.startsWith(type) &&
                      m.name.toLowerCase().includes(search.toLowerCase()),
                  )
                  .map((m) => (
                    <section>
                      {file(m.id, true)}
                      <h4>{m.name}</h4>
                      <p>
                        {bn(m.brand)} · {fmt(m.created)}
                      </p>
                      <button
                        onClick={() =>
                          confirm("Remove unused file?") && submit("remove", m)
                        }
                      >
                        Delete
                      </button>
                    </section>
                  ))}
              </div>
            </>
          )}
          {p === 8 && (
            <section>
              <div className="row">
                <Select
                  label="All accounts"
                  list={accounts}
                  value={acct}
                  set={F}
                />
                From
                <input
                  type="date"
                  value={range}
                  onChange={(e) => R(e.target.value)}
                />
                To
                <input
                  type="date"
                  value={end}
                  onChange={(e) => H(e.target.value)}
                />
              </div>
              <h3>Publishing outcomes · {rows.length}</h3>
              {nets.map((n) => {
                let list = rows.filter((j) => j.platform === n);
                return (
                  <p>
                    <Net n={n} /> {n} ·{" "}
                    {list.filter((j) => j.status === "Published").length}{" "}
                    published / {list.length} deliveries{" "}
                    <progress
                      value={
                        list.filter((j) => j.status === "Published").length
                      }
                      max={list.length || 1}
                    />
                  </p>
                );
              })}
              <p>
                Social counts require provider read permissions. Missing metrics
                are unavailable.
              </p>
              {rows
                .filter((j) => j.status === "Published")
                .map((j) => (
                  <div>
                    {line(j)}
                    <button onClick={() => submit("metrics", { id: j.id })}>
                      Refresh counts
                    </button>{" "}
                    {Object.entries(JSON.parse(j.metrics || "{}"))
                      .map(([k, v]) => k + " " + v)
                      .join(" · ") || "Unavailable"}
                  </div>
                ))}
            </section>
          )}
          {[4, 7].includes(p) && (
            <section>
              {rows.length ? (
                (p === 7
                  ? [...rows].sort((a, b) => b.updated - a.updated)
                  : rows
                ).map(line)
              ) : (
                <Empty>No matching deliveries</Empty>
              )}
            </section>
          )}
          {p === 9 && (
            <section>
              <h3>
                {d.email} · {d.role}
              </h3>
              <h3>Publishing setup</h3>
              <p>
                {d.online ? "Worker online" : "Worker offline"} ·{" "}
                {d.accounts.filter((a) => a.mode === "Connected").length}{" "}
                authorized accounts
              </p>
              <div className="row">
                {nets.map((n) => (
                  <span key={n}>
                    <Net n={n} /> {n} ·{" "}
                    {
                      accounts.filter(
                        (a) => a.platform === n && a.mode === "Connected",
                      ).length
                    }{" "}
                    connected
                  </span>
                ))}
              </div>
              {location.hostname === "localhost" && (
                <p className="warn">
                  Local workspace · Keep this Mac awake and signed in for
                  scheduled work. Meta needs a public HTTPS address to fetch
                  media. Manual accounts require you to publish the content
                  yourself.
                </p>
              )}
              <p>Scheduling timezone</p>
              <Select
                list={[
                  ...new Set([
                    zone,
                    "UTC",
                    ...Intl.supportedValuesOf("timeZone"),
                  ]),
                ]}
                value={zone}
                set={(zone) => submit("zone", { zone })}
              />
              <p>
                Meta {d.meta ? "configured" : "not configured"} · LinkedIn{" "}
                {d.linkedin ? "configured" : "not configured"}
              </p>
              {owner && (
                <>
                  <MetaPortal
                    settings
                    d={d}
                    act={act}
                    submit={submit}
                    go={go}
                  />
                  <button onClick={() => open("Add editor")}>Add editor</button>
                </>
              )}
            </section>
          )}
        </div>
      </main>
      {modal && (
        <div className="overlay">
          <fieldset disabled={busy}>
            <div className="row">
              <h2 className="grow">{modal}</h2>
              <button
                onClick={() => {
                  M("");
                  I({});
                }}
              >
                <X />
              </button>
            </div>
            {modal === "Create post" && composer()}
            {modal === "Post details" && details(item)}
            {modal === "Brand" && (
              <>
                {field("name", "Brand name")}
                {field("description", "Description")}
                {field("color", "", "color")}
                <Select
                  label="Logo from library"
                  list={media.filter((m) => m.type.startsWith("image"))}
                  value={item.logo || ""}
                  set={(logo) => change({ logo })}
                />
                <button className="primary" onClick={() => submit("brand")}>
                  Save brand
                </button>
              </>
            )}
            {modal === "Add editor" && (
              <>
                {field("email", "Email")}
                {field(
                  "password",
                  "Password · 12 characters minimum",
                  "password",
                )}
                <button onClick={() => submit("invite")}>Create editor</button>
              </>
            )}
            {modal === "Manage account" && (
              <>
                <p>
                  {item.name} · {item.id}
                </p>
                <Select
                  label="Unassigned"
                  value={item.brand}
                  list={brands}
                  set={(brand) => change({ brand })}
                />
                <button onClick={() => submit("assign")}>
                  Save assignment
                </button>
                <button onClick={() => connect()}>Reconnect</button>
                <button
                  onClick={() =>
                    confirm("Disconnect and discard saved access?") &&
                    submit("disconnect")
                  }
                >
                  Disconnect
                </button>
              </>
            )}
            {modal === "Connect account" && (
              <>
                <p>
                  Authorize eligible pages through the provider. Reconnecting
                  updates existing grants.
                </p>
                {owner && (
                  <MetaPortal d={d} act={act} submit={submit} go={go} />
                )}
                {["linkedin"].map((p) => (
                  <button
                    disabled={!d[p]}
                    onClick={() => submit("connect", { p })}
                  >
                    {p === "meta" ? "Instagram & Facebook" : "LinkedIn"} ·{" "}
                    {d[p] ? "Authorize" : "App credentials required"}
                  </button>
                ))}
                <h3>Manual destination</h3>
                <p>
                  Prepare content and schedule reminders. Delivery requires
                  manual action.
                </p>
                {field("name", "Page or profile name")}
                <Select
                  list={nets}
                  value={item.platform}
                  set={(platform) => change({ platform })}
                />
                <Select
                  label="Unassigned"
                  list={brands}
                  value={item.brand}
                  set={(brand) => change({ brand })}
                />
                <button className="primary" onClick={() => submit("manual")}>
                  Add manual account
                </button>
              </>
            )}
          </fieldset>
        </div>
      )}
      {toast}
    </>
  );
}
createRoot(document.getElementById("root")).render(<App />);
