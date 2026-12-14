# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
npm run dev        # Start dev server at http://localhost:5157
npm run build      # Type-check with tsc, then Vite production build
npm run lint       # ESLint with zero warnings allowed
npm run preview    # Preview the production build locally
```

```bash
npm test           # Run the Vitest suite once
npm run test:watch # Watch mode
npm run test:coverage
```

Vitest + React Testing Library. Most pages, redux slices, the api layer, and components actually wired into the app have coverage. Note: several component directories contain dead code with zero imports (unused `EditAndDisplay`/`DisplayAndToggle` variants in `collectionKnifePageComponents/`, individual social-link config components in `accountConfigurationComponents/` other than the generic `LinkConfiguration`, and a few unused `input/` components like `BladeLengthInput`) — these are intentionally untested since nothing renders them; only `LinkConfiguration` and `NewCollectionKnifeForm`'s actual input set are live.

### Docker / Production

```bash
docker build -t balisong-hub .     # Multi-stage build: Node 20 Alpine → Nginx
docker run -p 80:80 balisong-hub   # Serves built assets via Nginx on port 80
```

## Architecture

### Tech Stack

React 18 + TypeScript + Vite, Tailwind CSS (custom config — see below), Redux Toolkit, React Router v6, Axios, Motion (`motion/react`), FontAwesome, `@react-oauth/google`, `react-headroom`, AWS Amplify Gen 2.

### Backend

The app communicates with a **custom REST API**, base URL set per-environment via `VITE_API_BASE_URL`:
- **Production** (`.env.production`) — `https://balisongflippingcenter.com/api`, routed by CloudFront's `/api/*` behavior to the Terraform-managed production backend EC2 instance (see `BalisongFlippingCenterServer/CLAUDE.md` for current instance ID — it's re-created on infra changes, so don't hardcode it anywhere).
- **Test/staging** (`.env.test`) — points at the old `balisong-testing-server`, which was torn down on 2026-10-05 along with the staging frontend; there is no testing environment right now. See the backend repo's `CLAUDE.md` for how to rebuild it, then update `.env.test` with the new host.
- **Local dev** (`.env`) — `http://localhost:8080/api`

The Amplify backend (`/amplify`) is a mostly-boilerplate setup (Cognito auth + a placeholder DynamoDB `Todo` model) and is **not** used for the main app functionality.

### Authentication Flow

Two Axios instances are defined in `src/api/axios.ts`:
- `axiosApiInstance` — unauthenticated requests (login, register, public data)
- `axiosApiInstanceAuth` — authenticated requests; a request interceptor attaches the `Bearer` access token from Redux state, and a response interceptor automatically retries on `403` by calling `/auth/refresh-access-token` to get a new access token

> **Circular dependency fix:** `axios.ts` does not import `store` directly (that created a cycle: axios → store → authSlice → authActions → axios). Instead, the store is injected via `setStore(store)` called in `main.tsx` immediately after the store is created. Do not re-introduce a direct `store` import in `axios.ts`.

On app mount (`App.tsx`), the app restores a session by calling `/auth/refresh-token-login`, which authenticates purely from the HTTP-only `Refresh-Token-Cookie` — the refresh token is never readable by JS or stored in `localStorage`. To avoid a pointless 401 for visitors who have never logged in, the call only happens when `hasStoredSession()` (`authActions.ts`) is true: a non-sensitive `hasSession` flag in `localStorage` that login / admin-code verification / Google sign-in / a successful restore set, and logout or a failed restore clear. `hasStoredSession()` also treats (and deletes) a leftover `refreshToken` key from builds before this change, so those users stay logged in once while the old token is purged. The access token lives only in Redux state (never persisted).

Google OAuth is fully implemented — wired at the root via `<GoogleOAuthProvider>` in `src/main.tsx` (client ID is public/non-secret). The login page uses `@react-oauth/google` to handle the OAuth flow, and the backend registers/logs in Google users and prompts for a display name on first sign-in.

"Remember me" stores only a flag and email in `localStorage` — not the token itself.

### Redux State

Two slices in `src/redux/`:
- **`auth`** — `user: Profile | null`, `accessToken: string | null`, `rememberLoginCredentials`, loading/error state. Actions: `setCredentials`, `setNewAccessToken`, `setNewUser`, error/remember helpers.
- **`collection`** — `collection: Collection | null`, `collectionKnives: CollectionKnife[]`. Set on login alongside credentials.

Use `useAppSelector` / `useAppDispatch` from `src/redux/hooks.ts` (typed wrappers). The files in `src/hooks/` (`useAuth.tsx`, `useCollection.tsx`) are fully commented out — they were a prior context-based approach now replaced by Redux.

### Routing

All routes render inside `MainLayout` (auto-hiding header via `react-headroom` + `<Outlet>`). Three protection layers:
- **Public** — no guard
- **`ProtectedRoutes`** — redirects *authenticated* users away (login, register)
- **`AuthProtectedRoutes`** — role-based; accepts `allowedRoles: string[]` (currently `"USER"` or `"ADMIN"`); redirects unauthenticated users to `/login`, unauthorized roles to `/unauthorized`

User profile pages use dynamic routes: `/:account/:identifier` for profile, `/:account/:identifier/collection` for collection, `/:account/:identifier/collection/:knife` for a specific knife.

### Admin Dashboard (`/admin/**`)
`AdminLayout` + `AdminSidebar` — no normal site header/footer/nav, `ADMIN` role required (`AuthProtectedRoutes`). Pages, all under `src/pages/admin/`:
- `/admin` — `AdminDashboardPage`, currently just a pending-reports count
- `/admin/reports` — `AdminReportsPage`, the report review queue
- `/admin/accounts` — `AdminAccountsPage`, search an account then ban/suspend/mute it (backend: `/admin/accounts/**`, see the backend repo's `CLAUDE.md`)
- `/admin/catalog`, `/admin/catalog/import`, `/admin/catalog/makers/new|:slug/edit`, `/admin/catalog/knives/new|:slug/edit` — Maker/Knife CRUD + bulk-JSON import (backend: `/admin/catalog/**`). The catalog page groups knives by maker (collapsible, A–Z), then by the knife's optional `family` (`utils/groupCatalogKnives.ts`, also used by the public `/product-world/catalog` browse page and maker pages); the knife form suggests the maker's existing families

### Data Models (`src/modals/`)

Note the directory is named `modals` (not `models`) — this is intentional in this codebase.

- **`Profile`** — authenticated user; includes role, social links, display name, `identifierCode` (used in profile URLs alongside `displayName`)
- **`Collection`** — belongs to a user, holds an array of `CollectionKnife`
- **`CollectionKnife`** / **`CollectionKnifeDTO`** — detailed knife entry with specs (blade, handle, pivot, scores). `DTO` variant uses `File` for `coverPhoto`; the entity variant uses `string` (URL).
- **`Post`** / **`CollectionTimelinePostModal`** / **`PostCover`** / **`PostPreview`** / **`CreationPostDTO`** — post-related models for community feed and collection timeline events.

### Images

The backend stores images in **AWS S3** and returns full URLs (e.g. `https://bucket.s3.amazonaws.com/...`). The `Image` component (`src/components/Image.tsx`) detects this — if `imageId` starts with `http://` or `https://`, it renders a plain `<img src>` directly. Otherwise it falls back to the old `/file/${imageId}` arraybuffer fetch path (legacy). `ProfileImageDisplay` (`src/components/ProfileImageDisplay.tsx`) reads `user.profileImg` from Redux and renders the S3 URL directly.

### Media upload flow (direct-to-S3)

Post media and new-knife gallery media upload **directly from the browser to S3** — not through the backend. `src/api/directUpload.ts` has the two helpers:

- `uploadPostMediaDirect(postType, files)` — calls `POST /posts/upload-url`, then `PUT`s each file straight to S3 with a plain `axios` (not `axiosApiInstanceAuth` — no auth header, no cookies, just `Content-Type: file.type` matching what was requested). Used in `CreatePostPage.tsx`.
- `uploadKnifeGalleryMediaDirect(displayName, files)` — same pattern via `POST /collection/me/knife-gallery-upload-url`. Used in `NewCollectionKnifeSubmit.tsx`.

Both return `{key, uploadUrl, publicUrl, isVideo}[]`; only `publicUrl` is sent onward. `/posts/create` is now a plain JSON `POST` (`{postType, caption, media: [{url, description, referenceKnifeId}], ...}`), not `multipart/form-data` — raw files are never sent to the backend for posts. `/collection/me/add-knife` is still `multipart/form-data` (it carries `coverPhoto` + all the text fields), but `galleryFiles` became `galleryUrls: string[]`.

Single-image uploads (profile img, banner img, collection banner, knife cover photo) are untouched — still small multipart uploads through the backend.

### Component Conventions

**`EditAndDisplay` pattern** — components in `src/components/collectionKnifePageComponents/` (e.g. `BladeFinishEditAndDisplay.tsx`) each manage a single knife field. They render as read-only display by default and switch to an edit input on toggle. The owner's view gets `UsersCollectionKnifeDisplay`; others get `CollectionKnifeDisplay`.

**Multi-step knife form** — `AddNewKnifeToCollectionPage` orchestrates a 3-step flow: (1) `NewCollectionKnifeForm` (required fields + optional specs/rankings), (2) `GalleryInput` for photo uploads, (3) `NewCollectionKnifeSubmit` for API submission. State is lifted to the page component and passed down via props; `CollectionKnifeDTO` is the transfer object between steps.

**Input components** — `src/components/input/` contains individual controlled input components for each knife field. Each takes a `parent<FieldName>` prop (current value) and a `set<FieldName>OnChange` callback, following a consistent controlled-component pattern.

**`comboBoxData/`** — `src/comboBoxData/` contains static string arrays (e.g. `BladeFinish.ts`, `PivotSystem.ts`) that drive the dropdown options in input and `EditAndDisplay` components.

**SEO / page metadata** — every routed page calls `usePageMeta` (`src/hooks/usePageMeta.ts`) near the top of the component, before any early return. It sets the document title (`<title> | Balisong Flipping Center`), meta description (truncated to 160 chars), Open Graph tags, and the canonical URL on `https://www.balisongflippingcenter.com` (the apex domain 301s to `www` at CloudFront). Pass `noindex: true` for search, auth, edit, and "not found" states; pass `path` to collapse URL variants onto one canonical page (knife version/variant URLs all canonicalize to `/product-world/knife/:slug`). Pass `structuredData` (schema.org nodes) to emit one JSON-LD `@graph` in a `<script type="application/ld+json">`; it's dropped on `noindex` pages. Shared nodes and the `breadcrumbs()` builder live in `src/utils/structuredData.ts`. Current coverage: home (`WebSite` + `Organization`, logo `public/bfc-logo-512.png`), knives (`Product` with `Brand`, plus an MSRP `AggregateOffer` from in-production variants), makers (`Organization` with `sameAs` socials), learn topics (`Article`), and `BreadcrumbList` on knife/maker/learn/level/trick pages. `HowTo` is deliberately not used (Google retired its rich result); add `VideoObject` to trick pages once tutorials have real videos with thumbnails and upload dates. Site-wide fallbacks plus `og:image` (`public/og-default.png`, 1200×630) live in `index.html`, which is what non-JS link-preview crawlers (Discord, Reddit) see on routes that aren't prerendered. `public/robots.txt` blocks private/utility routes with `$`-anchored rules so profile URLs (`/:displayName/:code`) whose names merely start with a blocked word aren't caught.

**Catalog snapshot (backend-down fallback)** — the public catalog reads in `src/api/catalogApi.ts` call the API first (5 s timeout) and, only when the backend is unreachable, times out, or returns a 5xx, load a static copy from `/catalog-snapshot/` (`knives.json`, `makers.json`, `knives/<slug>.json`, `makers/<slug>.json`; knife search is filtered client-side by knife/maker name like the backend). A 404 from a healthy backend is never masked. `scripts/catalog-snapshot.mjs` (`npm run catalog:snapshot [outDir]`) writes the copy from the live public API; the prod deploy writes it into `dist/catalog-snapshot` before prerendering, so it's at most ~24 h behind (nightly deploy) — run the deploy manually after a big admin catalog edit. Locally, run `npm run catalog:snapshot` once (writes gitignored `public/catalog-snapshot/`) to browse the catalog with no backend. Admin catalog reads (`adminCatalogApi.ts`) stay live-only.

**Prerendering** — the prod deploy runs `npm run prerender` (`scripts/prerender.mjs`) after `vite build`: it serves `dist/` with `vite preview`, loads every public route in headless Chrome (`puppeteer-core` driving the system Chrome — `/usr/bin/google-chrome` on GitHub runners, override with `CHROME_PATH`), and writes the rendered HTML to `dist/__prerendered/<route>/index.html`, plus `dist/sitemap.xml` and `prerender-routes.json` (gitignored). Routes come from the hub/static pages, `LEARN_TOPICS`, `tricks.json`, the three trick levels, and every knife/maker in the live catalog API. A route that renders `noindex` (missing data, failed API call) is retried once, then fails the deploy. `scripts/sync-prerendered-routes.mjs` then mirrors `prerender-routes.json` into a CloudFront KeyValueStore (`AWS_PRERENDER_KVS_ARN` repo variable); the CloudFront viewer-request function serves `/__prerendered/...` for listed paths and the bare `index.html` shell for everything else. React mounts with `createRoot` over the prerendered markup, so pages behave exactly as before once JS loads. The deploy also runs nightly (08:00 UTC) and on manual dispatch so catalog edits reach the prerendered pages without a code change. **Adding a new public page type** means adding its routes to `collectRoutes` in the script.

### Tailwind Custom Configuration

The project overrides Tailwind's default color palette entirely — standard colors like `text-gray-500` will not work. Use only the defined custom colors:

| Token | Value |
|---|---|
| `dark-primary` | `#001314` |
| `blue-primary` | `#108198` |
| `shadow-green` | `#001a1a` |
| `shadow-green-offset` | `#003333` |
| `white` / `black` | standard |
| `light-blue` | `#99c2ff` |
| `blue` | `#0066ff` |
| `red` | `#b91c1c` |
| `green` | `#22c55e` |
| `gold` | `#e6b800` |
| `shadow` | `#808080` |
| `instagram-pink` | `#e1306c` |
| `shadow-red` | `#1a0000` |
| `shadow-red-offset` | `#330000` |

Breakpoints are also custom: `xsm` (100px), `sm` (550px), `md` (950px), `lg` (1310px). The `md` breakpoint (950px) is the main mobile/desktop threshold used throughout the header and components.

### Project Description
This is the front end repo for the project. The project directly communicates with the backend to complete the overall application. This is meant to be a website for balisong flipping enthusiest. The project is meant to consits with 3 main parts: 
1- A social media platform where users create accounts, have their own unique display names, accounts, knife collections and more where they can create posts and interact with others posts. Users can follow specific users, and the follow system is fully implemented (follow/unfollow, follower/following counts, `followingIds` on `UserDto`). Real-time 1-on-1 messaging via WebSocket is also fully implemented. Most all other social media features will apply on posts such as likes, flags, saves, bookmarking, and commenting. 
2- An informational area to display info on specific knives and companies/makers. This is important for new enthusiest to be able to see active balisong makers, their knives and all the info associated.
3- There will be a third section of the application known as the Tutorial Center where users will be able to view peoples posts on cool combos or tricks, or directly search tutorials on specific tricks.

This project is one little bit at a time. Claude needs to remember to plan with me first before doing any coding. Any questions must be asked and already existing code needs to stay relatively the same.

Also claude needs to remember that alot of the functionality will need to be implemented on the backend. The frontend will only be used as a GUI for everything.

## Product World & Tutorial Center — Design Notes

### `/learn` page entry point
When building out the **Product World** and **Tutorial Center** pages, include a small, unobtrusive link or card pointing logged-in users to the `/learn` page. These two areas are the primary support zones for new hobbyists, making them the natural discovery point for the learn page rather than cluttering the header nav or bottom nav. Something subtle — e.g. a "New to balisongs? Start here →" callout card near the top of each page — is the intended pattern.

### Video upload strategy
Native video uploads are capped at **90 seconds / ~150–200MB per file** — enough for trick clips, combo runs, and short show-off content. For longer tutorial content (full breakdowns, YouTube-length tutorials), the platform supports **YouTube URL embeds** rather than direct uploads. This keeps storage and infrastructure costs manageable while still surfacing long-form tutorial content in the community.

- **Short native clips** (trick combos, show-offs, buy/sell footage) → direct upload, 2 minute / 150 MB cap enforced on the frontend
- **Long tutorials** → YouTube embed via URL, video lives on YouTube's infrastructure
- The Tutorial Center post type should support a `youtubeUrl` field on the backend alongside the existing `mediaFiles` field. The frontend should render an embedded YouTube player when this field is present.
- This approach benefits creators too — their tutorials drive YouTube engagement while also reaching the balisong community on this platform.

## Future Implementation

- **Email verification** — Done. `UserRegistrationForm.tsx` redirects to `/register/verify/${email}` after a non-admin registration; `LoginForm.tsx` surfaces a "Verify email" link (routing to the same page) when login is rejected for being unverified. Google sign-in is unaffected — see the backend repo's Auth section for the full flow.

### Settings Page TODOs

- **Notifications settings** — Add a Notifications section to `ProfileConfigurePage.tsx` with toggles for email/push preferences (e.g. likes, comments, new followers). Depends on the notifications system being built on the backend first.
- **Privacy settings** — Add a Privacy section with controls for profile visibility (Public / Followers Only) and who can comment on posts. Ties into the follow system (which is fully implemented).
- **Connected Accounts** — Add a Connected Accounts section showing whether Google OAuth is linked, with the ability to link/unlink. Relevant since Google login already exists via `GoogleLoginComponent.tsx`.
- **Terms of Service page** — Done. `TermsOfServicePage.tsx` is built and routed at `/terms`.
- **Privacy Policy page** — Done. `PrivacyPolicyPage.tsx` is built and routed at `/privacy`.

## Legal TODOs (Pre-Launch)

### Priority 1 — Terms of Service & Disclaimers
- **Draft Terms of Service** — must include: user responsibility for local law compliance (balisongs are illegal/restricted in some U.S. states and countries), assumption of risk clause for trick/tutorial content, minimum age requirement (recommend 18+), and a clear statement that all transactions are off-platform and the site is not a party to any sale or exchange.
- **Buy/Sell post disclaimer** — add a visible notice on Buy/Sell posts: *"All transactions occur off-platform. Balisong Flipping Center is not a party to any sale and assumes no responsibility for off-platform exchanges."*
- **Tutorial/Combo post disclaimer** — add a visible notice on Tutorial/Trick Tutorial/Combo posts: *"Attempting these tricks involves risk of serious injury. Always use safety gear and train responsibly."*

### Priority 2 — Report / Flag System
- **Done**: `ReportModal.tsx` provides a "Report this post" flow on posts, comments, profiles, and messages, posting to `/reports`; the backend has a full review queue with an admin dashboard UI (`AdminReportsPage`).
- **Still open — Flagged content policy**: remove posts flagged as illegal sales in restricted jurisdictions, and document the policy publicly. A working report system plus a public policy statement are what demonstrate good-faith moderation and strengthen Section 230 coverage.

### Priority 3 — Attorney Review (~$500–$1,500 one-time)
- Hire a business or internet law attorney to draft/review the ToS. Bundle a Privacy Policy review at the same time.
- Services like Clerky or a local business attorney are cost-effective options.
- Only needs to happen once unless the platform changes significantly.

### Priority 4 — Privacy Policy (Legally Required)
- Required by law since the platform collects user data (email at minimum).
- Must address: **COPPA** (U.S. users under 13), **GDPR** (any EU users), **CCPA** (any California users).
- Bundle with attorney ToS review to keep costs down.
- The `/privacy` page (`PrivacyPolicyPage.tsx`) is built and linked in the footer; it still needs linking from the registration flow and attorney review of its content.

### Notes
- Platform model (neutral connector, no payment processing) is legally similar to Reddit/Instagram and well protected under Section 230.
- No payment processing = no PCI compliance, fraud liability, or money transmission laws to worry about.
- Good ToS + a working report system are the two most important protections before going public.