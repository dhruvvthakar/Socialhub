# soicalhub on this Mac

[Open the dashboard](http://localhost:4173) · [Social accounts](http://localhost:4173/#Social%20accounts) · [Settings](http://localhost:4173/#Settings)

## 1. Use the installed workspace

Sign in with the existing owner login. Settings shows the worker heartbeat, timezone and connected counts. Verify Asia/Kolkata or choose another timezone. Create brands and add manual accounts to rehearse drafts now. Manual reminders appear in the queue as Action Required. A disconnected row does not count. An OAuth connection creates a separate entry from a manually created row. Recreate any manual draft against the correct authorized account before scheduling.

The web app listens on 127.0.0.1 only. The two macOS login agents start at user sign-in and restart after a crash. Keep the Mac awake, powered, online and signed in. Browser closure is fine. Sleep, logout and shutdown pause processing. Overdue items run when the worker resumes. Check the queue before long absences. For uninterrupted operation during shutdown, plan a separate always-on machine.

The active installation is in ~/Library/Application Support/soicalhub. The original project data is a point-in-time copy. Do not start another worker there. Keep data/key and the SQLite database together. Back up the entire active data directory to encrypted storage with both services stopped. Never put the active folder, secrets, database or private media in a public repository.

Check the services in Terminal:

```sh
launchctl print gui/$(id -u)/local.soicalhub.web
launchctl print gui/$(id -u)/local.soicalhub.worker
```

To pause a service until the next login, use `launchctl bootout gui/$(id -u)/local.soicalhub.worker` or substitute web. To resume after bootout use `launchctl bootstrap gui/$(id -u) "$HOME/Library/LaunchAgents/local.soicalhub.worker.plist"` or substitute web. Review overdue jobs first.

## 2. Prepare the account roster now

Make a list by brand with the Facebook Page URL, linked Instagram username, LinkedIn Company Page URL and responsible administrator. Confirm the expected counts independently, including the extra LinkedIn Page. Obtain permission from every brand. Use only authorized admin logins. Keep login credentials out of the roster.

## 3. Meta developer setup

1. In [Meta Business Suite](https://business.facebook.com/), check each of the eight Facebook Pages. Confirm content creation access and link each intended professional Instagram Business or Creator profile to its corresponding Page. Personal Instagram profiles are ineligible for this connector. See [Meta’s Instagram collection](https://www.postman.com/meta/instagram/documentation/6yqw8pt/instagram-api).
2. In [Meta for Developers](https://developers.facebook.com/apps/) create a business app named soicalhub. Choose Page management and Instagram publishing with Facebook Login. Attach the business portfolio as prompted. This adapter uses a Facebook user grant and Page tokens. A stand-alone Instagram Login app uses different scopes. If Meta requires a Facebook Login for Business configuration ID, pause and adapt the login request before testing. This build uses a scope-based dialog.
3. Complete business contact details, logo, domain, publicly accessible privacy policy and data-deletion instructions. Use your actual business's approved pages. Explain stored grants, account names, uploaded media, posts, logs, retention, deletion requests and how access is revoked. Disconnect removes the local grant but does not erase history.
4. For later deployment add the exact Facebook Login valid OAuth redirect URI shown in section 5. In development use only eligible app-role admins and designated test assets. Do not assume all client accounts will be available.
5. In the app's use cases / permissions area request only the permissions needed. The current connector requests all five together.

| Permission | Demonstration |
|---|---|
| pages_show_list | Authorize, discover eligible Pages and select one |
| pages_read_engagement | Read Page data and available interaction totals |
| pages_manage_posts | Create a test Page post and open the result |
| instagram_basic | Identify the professional profile linked to the Page |
| instagram_content_publish | Upload an image, prepare a caption and show the Instagram result |

6. Complete Business Verification and any additional verification required in the dashboard. For third-party access request Advanced Access and App Review where required. Record each permission in use from consent through the result. Supply reproducible steps, an isolated reviewer workspace and authorized test assets. Never provide a personal social password or production owner login. Submit only demonstrations you have actually tested. [Meta permissions and review](https://developers.facebook.com/docs/insights/overview) · [Page publishing requirements](https://developers.facebook.com/docs/graph-api/reference/page/videos/)
7. After approval enable the appropriate live access. In Social accounts → Connect account authorize Instagram & Facebook, select permitted assets and repeat with other authorized administrators. Assign the returned Pages to brands. If Pages are missing, check Page tasks, profile linkage, selected assets and consent before reconnecting.

## 4. LinkedIn developer setup

1. In [LinkedIn Developers](https://www.linkedin.com/developers/apps) create a dedicated app for the operating business. Associate the company Page and have its super admin verify the app. Prepare the legal name, registered address, business website, privacy policy and a verifiable business email. Personal addresses do not pass this review.
2. Under Products request Community Management API Development tier. Provide accurate organization details and complete email verification. Explain the management of nine authorized organizations. Personal sharing access alone cannot publish for an organization. Review [LinkedIn’s application checklist](https://learn.microsoft.com/en-us/linkedin/marketing/community-management-app-review) before submitting.
3. Under Auth register the exact HTTPS callback in section 5. Confirm the approved scopes include rw_organization_admin for discovery, w_organization_social for posting and r_organization_social for social counts. If the read scope is unavailable, set LI_SCOPE to the approved space-separated discovery and publishing scopes only and leave counts unavailable. See [role requirements](https://learn.microsoft.com/en-us/linkedin/marketing/community-management/organizations/organization-access-control-by-role) and [Posts API](https://learn.microsoft.com/en-us/linkedin/marketing/community-management/shares/posts-api).
4. After Development approval test an organization you administer. The connector discovers approved ADMINISTRATOR roles. Check each Page independently if it is missing. Reauthorize if a grant expires and no refresh token is issued.
5. For Standard tier use Products after successful integration. Submit the upgrade form, a recording of the complete workflow, test credentials to an isolated review environment and detailed instructions. Show organization selection, customized caption, scheduling, processing and the published result. Approval and limits are determined by LinkedIn.

## 5. Stop here while keeping the server private

No public endpoint has been configured. Do not enter example domains in the portals. The [LinkedIn web authorization flow](https://learn.microsoft.com/en-us/linkedin/shared/authentication/authorization-code-flow) specifies HTTPS. Meta media publishing requires provider access to a signed file URL. A reviewer outside your Mac cannot use localhost. A public website with policy pages alone does not provide these routes.

When you decide to go online, use a stable HTTPS deployment and a separate isolated environment for app review. With the actual public origin substituted, register these exact URLs without trailing slashes:

- Meta — https://YOUR-HOST/callback/meta
- LinkedIn — https://YOUR-HOST/callback/linkedin

The server builds both from ORIGIN. Set the real ORIGIN without a trailing slash in the deployed server environment. Use a fresh production KEY on a fresh installation. When migrating encrypted data, preserve the existing key securely. Never rotate it by simply replacing it. Store META_ID, META_SECRET, LI_ID and LI_SECRET only in the server secret store or protected .env file. Do not send secrets in chat or include them in a review video. Restart both services after configuration. The local installation's .env is private and currently contains no provider credentials.

## 6. Pilot before scaling

1. Connect one test brand and confirm the correct account names, roles, timezone and media. Check the returned account identifiers in the provider dashboards.
2. With permission, schedule a harmless test delivery a few minutes ahead per platform. Use a JPEG for Instagram. Confirm the queue transitions, provider ID and actual visible post on each destination. Check processing separately for video.
3. Test media types individually and confirm the disconnected case on a test asset. Reconcile uncertain results before retrying. A post ID alone does not prove final visibility.
4. Add remaining authorized Pages in small batches. In Settings count only connected accounts. Verify **8 Instagram + 8 Facebook + 9 LinkedIn = 25**. Check brand assignments, apply platform-specific edits and preview each destination before scheduling real content.

Suggested review wording, only if accurate for your organization:

> soicalhub lets our authorized team select the business Pages we manage, group them by brand, customize posts and schedule them for specific destinations. Each destination has an independent publishing record. Administrators can disconnect access. We use the requested permissions for account discovery, publishing selected content and displaying available engagement counts.

## Local login portal
Open [Social accounts](http://localhost:4173/#Social%20accounts) as owner. If signed out, choose “Connect Facebook & Instagram after sign-in” on the workspace login. The owner can enter the Meta App ID and App Secret once in Settings instead of editing .env. Server environment credentials take priority. The portal encrypts the secret using the installation key. Use Continue with Facebook to grant access on Facebook itself. Check the returned connected accounts and assign them to brands. Meta may require an HTTPS callback and approved access before this step can succeed.
