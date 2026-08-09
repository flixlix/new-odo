# Strava & Garmin: third-party route save / export

**Date:** 2026-08-09  
**Branch:** `research/strava-garmin-export`  
**Question:** What do Strava and Garmin allow for saving/exporting routes from a third-party app (auth, rate limits, review, GPX fallback gaps)?

## Product context (locked)

- Export always produces GPX; Strava is the first deep integration, then Garmin.
- Connection = linked external account used for Export.
- odo does not do in-app navigation.
- odo **Route** remains source of truth; Export hands a Route to another system to ride or store.

Glossary terms used as in `CONTEXT.md`: Route, Export, Connection, Rider.

---

## 1. Strava

### 1.1 Create/save routes vs activities

| Capability | API support | What it creates |
| --- | --- | --- |
| Create / mutate a **Route** | **Not available** on the public V3 Routes API | N/A — Routebuilder / web only |
| Read / list Routes | Yes (`GET /routes/{id}`, athlete routes list) | Existing Strava Route metadata |
| Export existing Route as GPX/TCX | Yes (`GET /routes/{id}/export_gpx`, `…/export_tcx`) | File download of a Route already in Strava |
| Upload GPX/FIT/TCX | Yes (`POST /uploads`) | A Strava **Activity** (completed workout), not a Route |
| Create manual Activity | Yes (`POST /activities`) | Manual Activity |

Primary sources:

- Routes partner docs state creation is Routebuilder-only: [Strava Routes V3 API](http://strava.github.io/api/partner/v3/routes/) — *“Currently it is only possible to create routes using the Routebuilder web interface.”*
- Public reference lists only read/export Route operations (`getRouteById`, `getRoutesByAthleteId`, `getRouteAsGPX`, `getRouteAsTCX`): [API Reference — Routes](https://developers.strava.com/docs/reference/#api-Routes)
- Uploads enqueue **activity** processing: [Uploading to Strava](https://developers.strava.com/docs/uploads/) — *“The activity will not appear in other API requests until it has finished processing successfully.”*
- Manual GPX → **Route** is a first-party web UX, not an API: [Uploading Route Files](https://support.strava.com/en-us/articles/15402061-uploading-route-files) (Dashboard → My Routes → Create New Route → upload GPX → Save).

**Implication for Export:** a Strava Connection cannot programmatically “save an odo Route as a Strava Route.” The write path that exists creates an **Activity**, which is the wrong domain object for “planned ride to follow later.”

### 1.2 OAuth scopes

Auth is OAuth 2.0; users may uncheck individual scopes. Apps must verify granted scopes. Access tokens expire after six hours; refresh tokens rotate. ([Authentication](https://developers.strava.com/docs/authentication/))

Relevant scopes:

| Scope | Relevance to Export |
| --- | --- |
| `activity:write` | Required to create manual activities and **uploads** (GPX → Activity) |
| `read` | Public routes/profile/etc. (read-oriented; not sufficient for private routes) |
| `read_all` | Private routes (and private segments/events); needed for private Route export endpoints |
| `activity:read` / `activity:read_all` | Read activities (not needed for push-only Export, but often paired) |
| `profile:write` | Weight/FTP / star segments — not required for Export |

Source: [Authentication — scope table](https://developers.strava.com/docs/authentication/).

For a Strava Connection aimed only at pushing completed-looking uploads, `activity:write` is the write scope. There is **no write scope for Routes** because there is no create-route endpoint.

### 1.3 Rate limits

Defaults ([Rate Limits](https://developers.strava.com/docs/rate-limits/)):

| Bucket | Default |
| --- | --- |
| Overall | 200 / 15 min, 2,000 / day |
| “Non-upload” (everything except create activity, create upload, upload media) | 100 / 15 min, 1,000 / day |

- Resets: 15-minute walls at :00/:15/:30/:45; daily at midnight UTC.
- Over limit → `429` with JSON error; short-term overages still count toward daily.
- Headers: `X-RateLimit-*` and `X-ReadRateLimit-*`.
- Upload endpoints (`POST` activities / uploads / media) are **excluded** from the non-upload bucket but still count against overall limits.

### 1.4 API access / approval

From [Getting Started](https://developers.strava.com/docs/getting-started/) and [Rate Limits](https://developers.strava.com/docs/rate-limits/):

1. Strava account + **active Strava subscription** required to create an API application.
2. New apps start in **Single Player Mode** (athlete capacity **1** — developer’s own account).
3. Dashboard upgrade → capacity **10**, raised read/overall limits (200/2,000 read; 400/4,000 overall per 15 min/day).
4. Beyond 10 athletes → **submit for review** (Developer Program form, screenshots of Strava data surfaces + Connect with Strava). *“increased access is not a guarantee.”*
5. Brand Guidelines + API Agreement / API Policy compliance required.

[API Policy (2026)](https://m.strava.com/legal/api_policy) adds Access Tiers (Standard up to 10 or 9,999 registered users; Extended Access 10k+ case-by-case), subscription requirements for Standard Tier, and discretionary admission / rate-limit increases with **no fixed review SLA**.

[API Agreement](https://www.strava.com/legal/api) highlights: no apps that compete with or replicate Strava; Strava Data for a user may only be shown to that user; volume limits; upload of activities to Strava is explicitly contemplated (Agreement §7 Uploading). Developer homepage also warns revocation for uses that enable virtual races or **replicate Strava sites/services/products** ([developers.strava.com](https://developers.strava.com/)).

Brand: Connect with Strava buttons must hit official authorize URLs; logos/attribution rules in [Brand Guidelines](https://developers.strava.com/guidelines/).

### 1.5 GPX upload paths (and Route gap)

**Programmatic (API):**

- `POST https://www.strava.com/api/v3/uploads` with `data_type=gpx` (or `gpx.gz`, fit, tcx, …), multipart `file`, `activity:write`.
- Async: poll `GET /uploads/{id}`; recommend ≥1s interval; mean processing &lt;2s.
- Files generally require a **time on each trackpoint**; malformed/duplicate → errors. ([Uploads](https://developers.strava.com/docs/uploads/))
- Result object is an **Activity**, not a Route.

**Manual Route import (first-party, not API):**

- Web Routebuilder GPX upload → Save as Route. ([Uploading Route Files](https://support.strava.com/en-us/articles/15402061-uploading-route-files))

**API Route export (opposite direction):**

- `GET /routes/{id}/export_gpx` — useful if odo ever pulls from Strava; not a push path for odo → Strava.

### 1.6 Gaps (Strava)

1. **No create/update/delete Route API** — cannot deep-save a planned odo Route into Strava’s Route library.
2. **Upload = Activity** — using uploads for Export mislabels a planned ride as a completed activity (feed/stats pollution risk).
3. **Timestamped trackpoints** for GPX activity upload — planned Routes may lack real timestamps; synthetic times may be needed or upload fails.
4. **Athlete capacity / review gate** before real multi-Rider Connections.
5. **Scope opt-out** — Rider can grant Connection without `activity:write`.
6. **Policy risk** — route-planning product must stay clearly additive; “replicate Strava” language is broad ([API Agreement](https://www.strava.com/legal/api), [API Policy §5.2](https://m.strava.com/legal/api_policy)).
7. **GPX fallback for true Routes** still requires Rider to complete web Routebuilder import manually; API Connection cannot close that loop.

---

## 2. Garmin

### 2.1 Route push / Courses API

Garmin’s **Courses API** (Garmin Connect Developer Program) is the intended partner path to publish **courses** to a user’s Garmin Connect account so they can sync to compatible wearables / cycling computers and start from the device Courses menu. ([Courses API](https://developer.garmin.com/gc-developer-program/courses-api))

Sibling push API: **Training API** for workouts/plans (not courses). ([Training API](https://developer.garmin.com/gc-developer-program/training-api), [Program Overview](https://developer.garmin.com/gc-developer-program/overview/))

Public marketing pages describe features and flow; full REST schemas live behind program access (portal / Deliverables). Public facts that are documented:

- REST architecture; multi-project support.
- After End User consent, partner sends data to Garmin Connect; **Garmin Connect handles device interaction**; user syncs device to download.
- New course-capable devices supported when users add them.
- After approval: test against **production with throttled access**.

Agreement defines Courses API as part of the Connect Developer Program and End User Data as including training data (plans, **courses**, workouts). ([Garmin Connect Developer Program Agreement PDF](https://developerportal.garmin.com/sites/default/files/Garmin%20Connect%20Developer%20Program%20Agreement.pdf))

### 2.2 Auth

- Program FAQ: all Developer Program APIs use **OAuth 2.0**. ([Program FAQ](https://developer.garmin.com/gc-developer-program/program-faq/))
- Consent + notice obligations when transferring End User Data to Garmin (link to Garmin Connect privacy notice; express consent). (Agreement §4.5)

### 2.3 Device delivery

Documented partner flow ([Courses API](https://developer.garmin.com/gc-developer-program/courses-api)):

1. User consents.
2. Partner publishes course to Garmin Connect.
3. User syncs device (Connect mobile / Express / Wi‑Fi as device supports).
4. User starts course from device Courses / Navigation → Courses UI.

Official device docs describe the Connect → Send to Device → sync pattern, e.g. [Edge 1040 — Following a Course From Garmin Connect](https://www8.garmin.com/manuals/webhelp/GUID-0083D0A0-EA6E-41F0-8207-3F1498875E61/EN-US/GUID-3E9F932E-22BF-4454-8520-1EFCA047EF87.html).

odo still does not navigate; Garmin (or the Rider’s device) owns on-device following.

### 2.4 Review / partner requirements

From [Program FAQ](https://developer.garmin.com/gc-developer-program/program-faq/) and [Overview](https://developer.garmin.com/gc-developer-program/overview/):

| Item | Stated rule |
| --- | --- |
| Audience | **Enterprise / business use** (“only for business use”) |
| Cost | No licensing/maintenance fees for program access; some metrics/commercial device programs may have fees |
| Application | Request program access; status within **~2 business days** if confirmed |
| Integration time | Typical **1–4 weeks** after approval + integration call |
| Environment | Production + **throttled** access post-approval |
| Branding | Official Connect logo / branding requirements included |
| Support | Direct Developer Program support; sample code noted for Health/Activity/Women’s Health (not Courses) on overview page |

Agreement extras (PDF):

- Garmin may require Licensee Application **review** before publish; approval discretionary; may rescind License Key. (§4.2)
- Must follow Application Requirements / UX guidelines; no excessive/abusive request volume (§5.2.f).
- Must not reverse-engineer APIs; must not expose End User Data via an unapproved third-party API. (§5.2)
- Not designed for life-critical navigation. (§5.2.d)

**Gap vs Strava:** Garmin deep push is partner-gated from day one; there is no self-serve public “upload course” API analogous to Strava’s open Uploads API.

### 2.5 GPX fallback

Without Courses API approval, Riders can still:

1. Download GPX from odo Export (always).
2. Import as a **Course** in Garmin Connect (web Courses import / share-to-Connect patterns common in the wild; device manuals document Send to Device + sync once a course exists in Connect — see Edge manual above).
3. Optionally copy GPX to device storage (`Garmin/NewFiles`) via USB — community/device practice; treat as Rider-operated fallback, not a partner API.

**What GPX fallback does not give:** automatic Connection-based push, status callbacks, or odo-controlled device delivery. Semantic match (Course vs Activity) depends on the Rider importing as a Course, not as an Activity.

### 2.6 Gaps (Garmin)

1. **Partner approval + business-use framing** before any Courses API Connection.
2. **Throttled** production access; numeric rate limits not published on public Courses pages.
3. Detailed course payload / idempotency / error codes **behind portal** — cannot finalize technical design from public docs alone.
4. Device sync is **async and user-mediated**; publish ≠ on-device until sync.
5. Device storage / course-type mismatches (e.g. activity type filtering on some devices) are device UX risks outside odo.
6. Reverse-engineered Connect endpoints are **out of policy** for a real product Connection (Agreement §5.2).

---

## 3. What “saved” means

| System | Planned path object | Completed ride object | Maps to odo Route? |
| --- | --- | --- | --- |
| **odo** | **Route** — library item; Export acts on it; odo does not navigate | N/A (until ridden elsewhere) | Source of truth |
| **Strava** | **Route** — Routebuilder path; followable / exportable; API read-only for third parties | **Activity** — recorded or uploaded workout; API can create via uploads | Ideal: Strava Route. Available via API write: Activity only |
| **Garmin Connect** | **Course** — published for device Courses menu / navigation follow | **Activity** — completed activity (Health/Activity APIs are inbound analytics) | Ideal: Course via Courses API |

Language caution (from `CONTEXT.md`): avoid calling an odo Route an “activity” until it is imported into Strava/Garmin as that object.

---

## 4. Failure modes and what GPX-always covers

| Failure | Deep Strava | Deep Garmin | GPX-always covers? |
| --- | --- | --- | --- |
| No create-Route API | Cannot save as Strava Route | N/A | Partial — Rider can manual-import GPX in Strava Routebuilder |
| Upload misused as Activity | Creates wrong object / feed noise | N/A | Prefer GPX + manual Route import over Activity upload for “save for later” |
| GPX missing timestamps | Activity upload may fail | Course import generally path-based | Manual Route/Course import more tolerant than Strava Uploads API |
| OAuth denied / scope opt-out | Connection incomplete | Consent incomplete | Yes — file download still works |
| Rate limit / throttle | `429` / delayed uploads | Throttled partner access | Yes |
| App not reviewed / capacity | Cannot auth &gt;N athletes | Cannot use Courses API | Yes |
| Partner rejection | Review denied | Program denied | Yes |
| Token revoke / deauth | Push fails | Push fails | Yes |
| Publish OK, device not synced | N/A (Strava cloud Route/Activity) | Course in Connect but not on device | GPX + USB / manual Send to Device |
| Policy / brand violation | Access revoked | License Key rescinded | GPX file from odo still works offline |

**Bottom line:** GPX-always is the reliability floor and the only path that preserves “planned ride” semantics on Strava today without partner-only Garmin access. Deep integrations buy convenience (and, for Garmin, correct Course semantics), not truthfulness of the Route.

---

## 5. Implications for v1 (Strava-first) vs next (Garmin)

### v1 — Strava-first

1. Ship **GPX Export** as the guaranteed outcome of every Export.
2. Treat Strava Connection as optional convenience — but **do not promise “saved as Strava Route”** unless Strava grants a create-route capability (not in public API today).
3. If a deep Strava action is offered, decide product copy carefully:
   - **Recommended honesty:** “Download GPX” + guided link to Strava web Route import; or “Open in Strava” instructions.
   - **Avoid by default:** silent `POST /uploads` as “Save route” (creates Activity).
   - **Only if product explicitly wants “log as activity”:** then `activity:write` + uploads, with clear Rider-facing language.
4. Plan for Single Player → 10 → review before multi-Rider Connections; maintain subscription for the API app owner.
5. Keep odo Route canonical; optional per-destination Export status may hang off Route (`CONTEXT.md`).

### Next — Garmin

1. Apply early to **Garmin Connect Developer Program** (Courses API); budget partner timeline (days for intake, weeks for integration).
2. Map odo Route → **Course** (not Activity). This is the closest semantic match among the two vendors.
3. Until approval, GPX + Connect Course import / Send to Device is the fallback story.
4. Model Connection + consent UX to satisfy Garmin notice/consent clauses; assume throttling and async device sync in UX (“Saved to Garmin Connect — sync your device”).

---

## 6. Integration approach notes (for later grilling — not architecture lock)

Shortlist of options to pressure-test later; **not** a decision:

1. **GPX-primary Export UX** — always download/share file; deep buttons secondary.
2. **Strava Connection phases** — OAuth + athlete identity first; defer any write until Route-create exists or product accepts Activity semantics.
3. **Guided Strava Route import** — share sheet / files deep link + short “import in Routebuilder” checklist using [official help](https://support.strava.com/en-us/articles/15402061-uploading-route-files).
4. **Ask Strava** (`developers@strava.com`) whether partner/allowlisted create-route or GPX→Route exists beyond public docs ([API Policy §3.2 allowlist language](https://m.strava.com/legal/api_policy)).
5. **Garmin Courses API track** — separate program application; treat as second Connection type with partner SLA.
6. **Export status model** — `pending | published_to_connect | failed | gpx_only` per destination; never mutate odo Route geometry from partner response.
7. **Synthetic timestamps** — if Activity upload is ever used, define deterministic trackpoint times; document that this is Activity-only.
8. **Do not scrape / reverse-engineer** Garmin Connect private endpoints for production Connection (Agreement prohibition).
9. **Brand/compliance checklist** — Strava Connect button assets + Garmin brand pack before store/review screenshots.
10. **Capacity planning** — Strava 15-min/day headers; Garmin throttle unknown until portal docs; queue Export jobs.

---

## Sources (primary)

### Strava

- [API Reference](https://developers.strava.com/docs/reference/) (Routes, Activities, Uploads)
- [Routes V3 (partner docs)](http://strava.github.io/api/partner/v3/routes/)
- [Authentication](https://developers.strava.com/docs/authentication/)
- [Rate Limits](https://developers.strava.com/docs/rate-limits/)
- [Uploading to Strava](https://developers.strava.com/docs/uploads/)
- [Getting Started](https://developers.strava.com/docs/getting-started/)
- [Developers home / Agreement links](https://developers.strava.com/)
- [API Agreement](https://www.strava.com/legal/api)
- [API Policy](https://m.strava.com/legal/api_policy)
- [Brand Guidelines](https://developers.strava.com/guidelines/)
- [Uploading Route Files (Help Center)](https://support.strava.com/en-us/articles/15402061-uploading-route-files)

### Garmin

- [Courses API](https://developer.garmin.com/gc-developer-program/courses-api)
- [Training API](https://developer.garmin.com/gc-developer-program/training-api)
- [Program Overview](https://developer.garmin.com/gc-developer-program/overview/)
- [Program FAQ](https://developer.garmin.com/gc-developer-program/program-faq/)
- [Garmin Connect Developer Program Agreement (PDF)](https://developerportal.garmin.com/sites/default/files/Garmin%20Connect%20Developer%20Program%20Agreement.pdf)
- [Edge 1040 — Following a Course From Garmin Connect](https://www8.garmin.com/manuals/webhelp/GUID-0083D0A0-EA6E-41F0-8207-3F1498875E61/EN-US/GUID-3E9F932E-22BF-4454-8520-1EFCA047EF87.html)

---

## Open questions (need vendor / portal answers)

1. Does Strava offer any non-public partner endpoint to create Routes from GPX?
2. Exact Courses API request schema, idempotency, and numeric throttle limits (Garmin portal).
3. Whether odo’s route-generation positioning is compatible long-term with Strava’s “no replicate” policy once Export + generation scale.
