# soicalhub

**Installed Mac workspace** — [Start here](START-HERE.md). The commands below are for a separate installation.
Single-tenant publishing workspace for a small team. One isolated installation per company.

## Design and rollout
1. Node 26, Express and React. SQLite WAL on a local persistent disk. Users have owner or editor roles. Sessions and OAuth state expire. Brands own media and group accounts. Accounts store encrypted grants. Jobs snapshot the destination, brand, caption and media references at creation. Events preserve revisions. Batch keys deduplicate submission.
2. Connect authorized assets via Meta Facebook Login and LinkedIn authorization code grants. Verify results on test pages before granting access to live pages.
3. Upload private media. The API signs expiring read URLs for Meta. LinkedIn receives binary uploads. Keep the volume encrypted.
4. Run a separate worker. Atomic claims isolate individual deliveries. Back off on throttling. Unknown outcomes require human reconciliation before retry. Calendar edits only affect unclaimed work.
5. Compare delivery outcomes and fetch available social counts. Validate permissions, backup recovery and load before rollout. For horizontal scaling migrate claims to PostgreSQL SKIP LOCKED and media to private object storage first.

## Start locally
Use Node 26 and npm, plus ffprobe on PATH for video validation. From the source directory run:

```sh
npm ci
npm run build
npm start
```

In a second terminal run `npm run worker`. Open http://localhost:4173 on the same computer. The first local user becomes owner. Claim this account immediately on a trusted device. The local key and database are created in data/. Use a fresh encrypted installation for production. Never replace the key for an existing installation. Sessions expire after 24 hours.

1. Create brands and choose a brand from the header before uploading its assets. Edit a brand to select an uploaded logo.
2. In Social accounts add manual destinations or authorize approved apps. Assign each discovered account through its pencil button. Repeat OAuth for other admins. Reauthorization preserves assignments. Disconnect removes the local grant. Revoke provider access separately if needed.
3. Create a post and check the selected destination list. Selecting a brand in the header before creation preselects its accounts, including manual entries. Filters inside the composer preserve earlier selections. Each platform inherits Default until edited, then has its own caption and ordered media. Check previews, time and timezone.
4. Editors can save drafts and request approval. An owner approves from the queue. Overdue approvals dispatch immediately. Each destination is edited independently after submission. Use Edit / reschedule for dates outside the visible calendar. Drag within the visible grid.
5. Bulk scheduling accepts UTF-8 lines without a header, one per account. Use the ID in Manage account for duplicate names. The third field includes everything after the second comma. No quoted multiline fields. All rows use the same selected media. Example:

```
LinkedIn:Acme,2027-12-20T10:00,Company news, December edition
Facebook:Acme,2027-12-20T10:30,Hello everyone
```

Manual destinations never post automatically. At the scheduled time the worker flags Action Required. Check the native Page before copying the caption and downloading media. Unknown outcomes also need reconciliation. Never retry blindly. A returned provider ID records API acceptance. Later moderation, removal or visibility changes are not tracked.

## Always-on installation
Local processing stops during shutdown or sleep. Overdue jobs run on restart. Use a dedicated always-on Linux host with Docker Compose, a local encrypted volume, current backups, outbound HTTPS and a TLS reverse proxy. This single-host design relies on local SQLite locks. Never mount its database over NFS.

- Copy .env.example to .env, restrict to mode 600 and set ORIGIN to the exact public HTTPS origin without a trailing slash. Generate KEY with `openssl rand -hex 32`. Set ADMIN_EMAIL and a unique long ADMIN_PASSWORD for initial provisioning. Remove those two bootstrap variables after first sign-in and recreate containers with the same key. Protect both secrets and backups.
- Run `docker compose up -d --build`. Forward HTTPS to 127.0.0.1:4173 preserving the original Host. Set upload limits around 155 MB and enforce request limits at the proxy. Exclude OAuth query strings and signed URLs from logs. The proxy must allow provider fetches of /asset/* and callbacks. Check both container logs and the dashboard worker warning. Keep host clocks synchronized.
- Optional ALERT_URL accepts an HTTPS webhook receiving JSON with a text property including destination and job ID. Use a trusted endpoint. Without it, failures appear in the app only.
- Back up the volume while both services are stopped and retain the key separately. Test recovery with outbound publishing disabled before starting workers. Verify no pending or uncertain jobs will be duplicated.
- Before exposing to a wider team, review application security, set up password rotation and recovery, add upload malware scanning, put resource limits around processing and load test. This release has no self-service recovery or tenant isolation. Login throttling behind the proxy is shared.

## Provider setup and research
Register exact redirect URIs below with the same origin as the app. Permissions depend on the app's approved products and the consenting administrator. Use test pages and minimal privileges. Plan for provider review, privacy and deletion instructions, verification and screencasts before external rollout. Review API version sunsets periodically.

### Meta
Set META_ID and META_SECRET. Register ORIGIN/callback/meta for Facebook Login. Default Graph v27.0. Request pages_show_list, pages_read_engagement and pages_manage_posts for Page publishing, plus instagram_basic and instagram_content_publish for linked Instagram professional profiles. Use a Page admin with content creation tasks. Personal Instagram profiles and private Facebook profiles are excluded. Business portfolio setups can require additional business permissions. Advanced Access and App Review may be required for non-app-role users. This connector exchanges the user grant for a long-lived token and stores the Page grant. Reconnect if revoked or expired.

Facebook supports text with inline links, one photo or one video per delivery here. Instagram supports JPEG, 2–10 still images or a single MP4 Reel. The adapter reads account publishing quota, polls container processing and then publishes. Media must be reachable through a one-hour signed HTTPS URL. Test actual sizes, codecs, duration and aspect ratios on authorized assets. Provider rules still apply.

- [Meta Instagram collection](https://www.postman.com/meta/instagram/documentation/6yqw8pt/instagram-api)
- [Page video publishing permissions](https://developers.facebook.com/docs/graph-api/reference/page/videos/)
- [Instagram publishing quota](https://developers.facebook.com/docs/graph-api/reference/shadow-ig-user/content_publishing_limit/)
- [Insights and permission review](https://developers.facebook.com/docs/insights/overview)

### LinkedIn
Set LI_ID and LI_SECRET and register ORIGIN/callback/linkedin. Apply for Community Management Development and then Standard tier as appropriate. The default LI_VERSION is 202611. Request rw_organization_admin for organization discovery, w_organization_social for publishing and r_organization_social for social counts. Override LI_SCOPE with approved space-separated scopes if read access is unavailable. Discovery is limited to approved administrator roles. Other eligible roles may need manual handling. Automatic refresh only works if LinkedIn issues a refresh token. Otherwise reconnect.

Supported adapter paths include text, images, multi-image, a single video or PDF. Files are uploaded and processed before submitting the organization post.

- [Program approval and tiers](https://learn.microsoft.com/en-us/linkedin/marketing/community-management/community-management-overview)
- [Organization roles](https://learn.microsoft.com/en-us/linkedin/marketing/community-management/organizations/organization-authorizations/getting-started)
- [Posts and permissions](https://learn.microsoft.com/en-us/linkedin/marketing/community-management/shares/posts-api)
- [Video uploads](https://learn.microsoft.com/en-us/linkedin/marketing/community-management/shares/videos-api)

## Verification and limits
Run `npm test` and `node smoke.js` with Chrome installed and port 4183 free. The browser test starts isolated processes with disposable data. It prints a temporary screenshot directory. Tests use no real provider credentials. Docker deployment, OAuth consent, provider media processing, real metrics and live publishing still need staging tests. Verify each format, revoke access, test refresh, restart a worker and reconcile post IDs before onboarding all 25 accounts.

This is a pilot. Captions are plain text with emoji, link and hashtag shortcuts. Images are normalized to JPEG on white (8 MB after conversion), discarding transparency. Original filenames remain visible. H.264 MP4 is capped at 150 MB and PDF at 100 MB. Full provider-specific technical validation occurs remotely. Mobile drag behavior has not been certified. Analytics covers delivery totals and available post interactions on demand. No reach, impressions, views or follower time series yet. Account sync time means last OAuth discovery. Listings currently load the entire workspace. Monitor volume growth and worker latency. The service stores edited snapshots and provider identifiers, not raw OAuth or response payloads.
