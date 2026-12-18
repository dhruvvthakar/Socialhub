import {
  env,
  origin,
  id,
  one,
  run,
  seal,
  open,
  sign,
  dir,
  check,
  audit,
  tx,
} from "./db.js";
import fs from "node:fs/promises";
const graph =
    "https://graph.facebook.com/" + (env.GRAPH_VERSION || "v27.0") + "/",
  rest = "https://api.linkedin.com/rest/",
  params = (x) => new URLSearchParams(x),
  sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function request(url, opts = {}) {
  const r = await fetch(url, { signal: AbortSignal.timeout(90000), ...opts }),
    raw = await r.text();
  let b;
  try {
    b = JSON.parse(raw);
  } catch {
    b = {};
  }
  if (!r.ok || b.error) {
    let msg =
      b.error?.message ||
      b.error_description ||
      b.message ||
      "HTTP " + r.status;
    throw Object.assign(
      Error(
        String(msg)
          .replace(/https?:\/\/\S+|[\w.-]{45,}/g, "[redacted]")
          .slice(0, 500),
      ),
      {
        code: r.status,
        limited: r.status === 429 || [4, 17, 32, 613].includes(b.error?.code),
        wait: Number(r.headers.get("retry-after")) || 60,
      },
    );
  }
  return {
    ...b,
    postId: r.headers.get("x-restli-id"),
    etag: r.headers.get("etag"),
  };
}
const meta = (t, path, data) =>
  request(graph + path, {
    headers: { Authorization: "Bearer " + t },
    ...(data ? { method: "POST", body: params(data) } : {}),
  });
const linked = (t, path, data) =>
  request(rest + path, {
    headers: {
      Authorization: "Bearer " + t,
      "LinkedIn-Version": env.LI_VERSION || "202611",
      "X-Restli-Protocol-Version": "2.0.0",
      "Content-Type": "application/json",
    },
    ...(data ? { method: "POST", body: JSON.stringify(data) } : {}),
  });
run(
  "create table if not exists integration_settings(provider text primary key, encrypted text not null)",
);
export function metaConfig() {
  if (env.META_ID && env.META_SECRET)
    return { client_id: env.META_ID, client_secret: env.META_SECRET };
  const saved = one(
    "select encrypted from integration_settings where provider='meta'",
  );
  return saved ? open(saved.encrypted) : {};
}
export function configureMeta(client_id, client_secret) {
  check(
    !env.META_ID && !env.META_SECRET,
    "Credentials are managed by the server environment",
  );
  check(
    typeof client_id === "string" &&
      /^[0-9]{5,30}$/.test(client_id) &&
      typeof client_secret === "string" &&
      /^[a-zA-Z0-9]{16,128}$/.test(client_secret),
    "Check the App ID and App Secret in Meta App Settings.",
  );
  run(
    "insert or replace into integration_settings values('meta',?)",
    seal({ client_id, client_secret }),
  );
}
function provider(p) {
  check(["meta", "linkedin"].includes(p));
  let li = p === "linkedin",
    client_id = li ? env.LI_ID : metaConfig().client_id,
    client_secret = li ? env.LI_SECRET : metaConfig().client_secret;
  check(
    client_id && client_secret,
    "Configure " + p + " app credentials first, or add a manual destination.",
  );
  return {
    li,
    client_id,
    client_secret,
    redirect_uri: origin + "/callback/" + p,
  };
}
export function authorize(p, state) {
  let { li, client_id, redirect_uri } = provider(p);
  return (
    (li
      ? "https://www.linkedin.com/oauth/v2/authorization"
      : "https://www.facebook.com/" +
        (env.GRAPH_VERSION || "v27.0") +
        "/dialog/oauth") +
    "?" +
    params({
      client_id,
      redirect_uri,
      state,
      response_type: "code",
      scope: li
        ? env.LI_SCOPE ||
          "rw_organization_admin w_organization_social r_organization_social"
        : "pages_show_list,pages_read_engagement,pages_manage_posts,instagram_basic,instagram_content_publish",
    })
  );
}
const token = (data) =>
  request("https://www.linkedin.com/oauth/v2/accessToken", {
    method: "POST",
    body: params(data),
  });
export async function discover(p, code, email) {
  const { li, ...app } = provider(p),
    found = [];
  if (li) {
    let g = await token({ ...app, code, grant_type: "authorization_code" });
    g.expiry = Date.now() + g.expires_in * 1000;
    for (let start = 0; ;) {
      let { elements } = await linked(
        g.access_token,
        "organizationAcls?q=roleAssignee&state=APPROVED&role=ADMINISTRATOR&start=" +
          start +
          "&count=50",
      );
      for (let e of elements) {
        let n = e.organization.split(":").pop(),
          org = await linked(g.access_token, "organizations/" + n);
        found.push(["LinkedIn", n, org.localizedName || n, g]);
      }
      if (elements.length < 50) break;
      start += elements.length;
    }
  } else {
    let { access_token } = await request(
      graph + "oauth/access_token?" + params({ ...app, code }),
    );
    let long = await request(
      graph +
        "oauth/access_token?" +
        params({
          client_id: app.client_id,
          client_secret: app.client_secret,
          grant_type: "fb_exchange_token",
          fb_exchange_token: access_token,
        }),
    );
    let after = "";
    do {
      let b = await meta(
        long.access_token,
        "me/accounts?fields=id,name,tasks,access_token,instagram_business_account{id,username}&limit=100" +
          after,
      );
      for (let a of b.data) {
        if (
          !a.tasks?.some((x) => x.includes("CREATE_CONTENT") || x === "MANAGE")
        )
          continue;
        found.push([
          "Facebook",
          a.id,
          a.name,
          { access_token: a.access_token },
        ]);
        let ig = a.instagram_business_account;
        if (ig)
          found.push([
            "Instagram",
            ig.id,
            "@" + ig.username,
            { access_token: a.access_token },
          ]);
      }
      after = b.paging?.next
        ? "&after=" + encodeURIComponent(b.paging.cursors.after)
        : "";
    } while (after);
  }
  check(found.length, "No eligible pages returned. Check roles and scopes.");
  tx(() => {
    for (let [platform, n, name, g] of found) {
      check(g.access_token);
      run(
        "insert into accounts values(?,?,?,'',?,?,?,'Connected') on conflict(platform,remote) do update set name=excluded.name,grantData=excluded.grantData,sync=excluded.sync,mode='Connected'",
        id(),
        name,
        platform,
        n,
        seal(g),
        Date.now(),
      );
      audit(email, "Connected · " + name);
    }
  });
  return found.length;
}
async function credentials(a) {
  check(a?.grantData, "Manual publishing or reconnection required");
  let g = open(a.grantData);
  if (g.expiry < Date.now() + 300000) {
    check(g.refresh_token, "Reconnect LinkedIn to renew authorization");
    let next = await token({
      client_id: env.LI_ID,
      client_secret: env.LI_SECRET,
      grant_type: "refresh_token",
      refresh_token: g.refresh_token,
    });
    g = { ...g, ...next, expiry: Date.now() + next.expires_in * 1000 };
    run(
      "update accounts set grantData=? where grantData=?",
      seal(g),
      a.grantData,
    );
  }
  return g.access_token;
}
async function poll(read, ready) {
  for (let i = 0; i < 50; i++) {
    let s = await read();
    if (s === ready) return;
    check(
      !["ERROR", "EXPIRED", "PROCESSING_FAILED"].includes(s),
      "Processing failed: " + s,
    );
    await sleep(4000);
  }
  throw Error("Media processing timed out");
}
async function upload(t, owner, m) {
  let video = m.type === "video/mp4",
    kind = video
      ? "video"
      : m.type === "application/pdf"
        ? "document"
        : "image",
    endpoint = kind + "s",
    data = await fs.readFile(dir + "/" + m.id);
  let { value: v } = await linked(t, endpoint + "?action=initializeUpload", {
    initializeUploadRequest: {
      owner,
      ...(video
        ? {
            fileSizeBytes: data.length,
            uploadCaptions: false,
            uploadThumbnail: false,
          }
        : {}),
    },
  });
  let urn = v[kind],
    parts = [];
  for (let part of video ? v.uploadInstructions : [v]) {
    let r = await request(part.uploadUrl, {
      method: "PUT",
      headers: {
        "Content-Type": "application/octet-stream",
        ...(video ? {} : { Authorization: "Bearer " + t }),
      },
      body: video ? data.subarray(part.firstByte, part.lastByte + 1) : data,
    });
    parts.push(r.etag);
  }
  if (video)
    await linked(t, "videos?action=finalizeUpload", {
      finalizeUploadRequest: {
        video: urn,
        uploadToken: v.uploadToken || "",
        uploadedPartIds: parts,
      },
    });
  await poll(
    async () =>
      (await linked(t, endpoint + "/" + encodeURIComponent(urn))).status,
    "AVAILABLE",
  );
  return urn;
}
export async function publish(j, commit) {
  let a = one("select * from accounts where id=?", j.account),
    t = await credentials(a),
    n = a.remote,
    caption = j.caption,
    files = JSON.parse(j.files).map((x) =>
      one("select * from media where id=?", x),
    ),
    video = files[0]?.type === "video/mp4";
  function final() {
    check(
      one("select mode from accounts where id=?", j.account).mode ===
        "Connected",
      "Disconnected",
    );
    commit();
  }
  if (j.platform === "LinkedIn") {
    let author = "urn:li:organization:" + n,
      assets = [];
    for (let m of files) assets.push(await upload(t, author, m));
    let content =
      assets.length > 1
        ? { multiImage: { images: assets.map((id) => ({ id })) } }
        : assets.length
          ? { media: { id: assets[0], title: files[0].name } }
          : undefined;
    final();
    let { postId } = await linked(t, "posts", {
      author,
      commentary: caption.replace(/[|{}@\[\]()<>\\*_~]/g, (c) => "\\" + c),
      visibility: "PUBLIC",
      distribution: {
        feedDistribution: "MAIN_FEED",
        targetEntities: [],
        thirdPartyDistributionChannels: [],
      },
      content,
      lifecycleState: "PUBLISHED",
      isReshareDisabledByAuthor: false,
    });
    return [postId, "https://www.linkedin.com/feed/update/" + postId + "/"];
  }
  if (files.length)
    check(
      origin.startsWith("https://"),
      "Meta media requires a publicly reachable HTTPS origin",
    );
  let urls = files.map((m) => {
    let exp = Date.now() + 3600000;
    return (
      origin +
      "/asset/" +
      m.id +
      "?exp=" +
      exp +
      "&sig=" +
      sign(m.id + ":" + exp)
    );
  });
  if (j.platform === "Facebook") {
    final();
    let r = await meta(
      t,
      n + (video ? "/videos" : urls.length ? "/photos" : "/feed"),
      video
        ? { file_url: urls[0], description: caption }
        : urls.length
          ? { url: urls[0], caption }
          : { message: caption },
    );
    if (video && r.id) {
      try {
        await poll(async () => {
          const v = await meta(t, r.id + "?fields=status");
          return v.status?.video_status?.toUpperCase();
        }, "READY");
      } catch {
        throw Error(
          "Video " +
            r.id +
            " accepted. Verify processing on Facebook before retrying.",
        );
      }
    }
    return [
      r.post_id || r.id,
      "https://www.facebook.com/" + (r.post_id || r.id),
    ];
  }
  let limit = await meta(
      t,
      n + "/content_publishing_limit?fields=config,quota_usage",
    ),
    q = limit.data?.[0];
  if (q && q.quota_usage >= q.config?.quota_total)
    throw Object.assign(Error("Instagram publishing limit reached"), {
      limited: true,
      wait: 3600,
    });
  async function container(data) {
    let { id } = await meta(t, n + "/media", data);
    await poll(
      async () => (await meta(t, id + "?fields=status_code")).status_code,
      "FINISHED",
    );
    return id;
  }
  let children = [];
  if (urls.length > 1)
    for (let image_url of urls)
      children.push(await container({ image_url, is_carousel_item: true }));
  let creation_id = await container({
    caption,
    ...(children.length
      ? { media_type: "CAROUSEL", children: children.join(",") }
      : video
        ? { media_type: "REELS", video_url: urls[0] }
        : { image_url: urls[0] }),
  });
  final();
  let { id } = await meta(t, n + "/media_publish", { creation_id });
  return [
    id,
    (await meta(t, id + "?fields=permalink").catch(() => ({}))).permalink || "",
  ];
}
export async function metrics(j) {
  let t = await credentials(
    one("select * from accounts where id=?", j.account),
  );
  if (j.platform === "Instagram") {
    let r = await meta(t, j.remote + "?fields=like_count,comments_count");
    return { likes: r.like_count, comments: r.comments_count };
  }
  if (j.platform === "Facebook") {
    let r = await meta(
      t,
      j.remote +
        "?fields=reactions.limit(0).summary(true),comments.limit(0).summary(true),shares",
    );
    return {
      reactions: r.reactions?.summary?.total_count,
      comments: r.comments?.summary?.total_count,
      shares: r.shares?.count,
    };
  }
  let r = await linked(t, "socialActions/" + encodeURIComponent(j.remote));
  return {
    likes: r.likesSummary?.totalLikes,
    comments: r.commentsSummary?.totalFirstLevelComments,
  };
}
