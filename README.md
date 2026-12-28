# Build-Log Radar

**See why your side projects stall — not just whether you worked on them.**

Build-Log Radar connects to your public GitHub activity, flags repos that went quiet for 4+ days (adjustable) after being active in the last 60 days, and asks **"What happened?"** in one tap (`Bug`, `Bored`, `Unclear next step`, `Waiting`, `No time`, or `Done`, plus an optional note).

---

## Core Loop & Guardrails

1. **Sign in with GitHub** (Firebase Auth) or click **Try demo** with realistic 60-day sample data (no login needed).
2. **Quiet repo detection:** Flags public non-fork repos active within the last 60 days that have no commits for `N+` days (default `4d`, adjustable `2d–14d`, optional `Include forks`).
3. **One-tap stall check-ins & `<10s` quick logs:** Tag why a repo stalled in one tap, or log a `Blocker` / `Win` anytime via **`+ Log`**.
4. **60-Day Burst & Gap Timelines:** Visualizes work bursts, quiet gaps, and the reason behind each gap per project.
5. **Dashboard & Weekly AI Summary:**
   - Shows **Top Blockers** (counts + concrete examples), **Stalled Projects**, and **Commit Hours (local time)**.
   - **No overclaiming:** refuses to rank blocker patterns from fewer than `5` problem logs (and refuses to name usual commit hours from fewer than `5` commits).
   - **3-sentence Weekly AI Summary** (`What happened`, `Main blocker`, `One next action`) generated via a Vercel serverless function using Gemini (`@google/genai`), cached per ISO week in Firestore.

### Privacy & Scope Guarantees
- **Public repos only:** `GithubAuthProvider` requests `read:user` only — never `repo` or `public_repo`.
- **Reload resilience:** Firebase Auth does not persist the GitHub OAuth access token across reloads. Build-Log Radar caches your `githubUsername` and 60-day activity in Firestore, falls back cleanly to public unauthenticated GitHub endpoints (`60 req/hr`) after reload, and provides a 1-tap **Reconnect GitHub** (`5,000 req/hr`) refresh.
- **No secret keys in frontend code:** `GEMINI_API_KEY` stays strictly server-side inside `/api/weekly-summary`. Requests to `/api/weekly-summary` verify the user's Firebase ID token with `jose`.
- **Strict Firestore rules:** [firestore.rules](firestore.rules) enforces owner-only reads/writes under `users/{uid}/...` with field type, size, and immutability validation.

---

## Stack (Free Tiers Only)

- **Frontend:** React + Vite + Tailwind CSS on Vercel
- **Auth & Database:** Firebase Auth (GitHub provider) + Cloud Firestore (Spark free tier)
- **Git Data:** GitHub REST API (`v2022-11-28`)
- **AI Summary:** Gemini API (`@google/genai` Interactions API, `gemini-helium` by default) via Vercel Node.js Function (`/api/weekly-summary`)

---

## Local Development

```bash
cd build-log-radar
npm install
npm run dev
```

Open `http://localhost:5173/` and click **Try demo (no login)** to use the full app without any API keys.

### Testing with Live Firebase, GitHub & Gemini Locally

1. Copy `.env.example` to `.env.local`:
   ```bash
   cp .env.example .env.local
   ```
2. Fill in your public Firebase Web App config (`VITE_FIREBASE_*`).
3. Add `GEMINI_API_KEY` and `FIREBASE_PROJECT_ID` to `.env.local` (server-side only — never prefix with `VITE_`).
4. Run `npx vercel dev` instead of `npm run dev` if you want `/api/weekly-summary` to execute locally alongside Vite.

---

## Tests & Build

```bash
npm test        # Vitest unit tests (radar logic, GitHub sync, Firestore mapping, summary API)
npm run build   # TypeScript check (src, api, tests) + Vite production bundle
```

---

## Setup & Deployment Guide (Free Tiers)

### 1. GitHub OAuth App
1. Open **GitHub -> Settings -> Developer settings -> OAuth Apps -> New OAuth App**.
2. Set **Authorization callback URL** to:
   ```text
   https://<YOUR_FIREBASE_PROJECT_ID>.firebaseapp.com/__/auth/handler
   ```
3. Copy the **Client ID** and generate a **Client Secret**.

### 2. Firebase Project (Auth + Firestore)
1. Create a free Firebase project on the **Spark** plan and register a Web App to get your `VITE_FIREBASE_*` keys.
2. In **Authentication -> Sign-in method**, enable **GitHub** and paste your GitHub OAuth Client ID and Client Secret.
3. In **Authentication -> Settings -> Authorized domains**, ensure `localhost` and your Vercel domain (e.g. `your-app.vercel.app`) are listed.
4. Create a **Cloud Firestore** database in Native/Standard mode.
5. Deploy the owner-only security rules from `build-log-radar/`:
   ```bash
   npx -y firebase-tools@latest use <YOUR_FIREBASE_PROJECT_ID>
   npx -y firebase-tools@latest deploy --only firestore:rules
   ```

### 3. Gemini API Key
1. Create a free-tier API key in **Google AI Studio** (`https://aistudio.google.com/`).
2. Store it only as `GEMINI_API_KEY` on the server (Vercel Environment Variables / local `.env.local`).

### 4. Deploy to Vercel
1. Import the repository into Vercel and set **Root Directory** to `build-log-radar`.
2. Add these **Environment Variables** in Vercel Project Settings:
   - Frontend (safe public identifiers): `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_STORAGE_BUCKET`, `VITE_FIREBASE_MESSAGING_SENDER_ID`, `VITE_FIREBASE_APP_ID`
   - Server-only (`/api/weekly-summary`): `GEMINI_API_KEY`, `FIREBASE_PROJECT_ID` (optional: `GEMINI_MODEL`, defaults to `gemini-helium`)
3. Deploy (or run `npx vercel --prod` from `build-log-radar/`).
4. Add your production Vercel domain to Firebase Console -> **Authorized domains**.
