# Leaflog

An installable iPhone food journal built with Next.js, TypeScript and Tailwind. The daily log, reference nutrients and citations stay in this browser's IndexedDB. A photo is resized, converted to JPEG and submitted only when scanning. Leaflog does not save photographs.

## Use

Open the production site in Safari, use Share → Add to Home Screen and enable Open as Web App if prompted. Open the installed app once while online to cache it. Use the installed app consistently for logging. Clearing site data removes local meals. Export JSON from the journal to keep a copy.

Photograph a meal or choose an existing photo using the adjacent image button. Sign in with the personal password, review the reference serving, adjust each quantity and confirm. Tap a logged meal to edit. Manual entry, history, nutrient totals and export work offline. Scanning and signing in need a connection.

The app represents missing values as unknown. A partial daily total counts only items with a value. Published references and portions have separate provenance. A nutrition label transcribed from the image remains unverified online until search provides supporting evidence. Replacing a food identity or reference by hand marks it as user-entered.

## Server setup

Use Node 24 and npm. Install with `npm ci`. Copy `.env.example` to `.env.local` for local development. In Vercel, use Project Settings → Environment Variables → Production. Redeploy after changes.

| Variable                                          | Purpose                                                                                                        |
| ------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| GEMINI_API_KEY                                    | Server-side key from a Google project with billing disabled                                                    |
| GEMINI_FREE_PROJECT_CONFIRMED                     | Set to true only after verifying that billing is disabled on the key's project                                 |
| APP_PASSWORD                                      | Unique personal password, at least 16 characters                                                               |
| SESSION_SECRET                                    | Random session signing secret, at least 32 characters                                                          |
| UPSTASH_REDIS_REST_URL / UPSTASH_REDIS_REST_TOKEN | Free Redis REST credentials. The Vercel integration's KV_REST_API_URL and KV_REST_API_TOKEN are also supported |
| FREE_SEARCH_ENABLED                               | true to attempt eligible free-tier Search grounding                                                            |

The vision stage uses Gemini 3.5 Flash-Lite. Search uses only Gemini 2.5 Flash-Lite on the explicitly confirmed free project. Availability depends on the Google account and model lifecycle. An additional extraction call normalizes supported research passages. If search is unavailable or lacks supporting metadata, the app retains the unverified photo reading. Search links come from SDK grounding chunks. The app never switches to paid grounding.

The server enforces six scan attempts per 24-hour window and twelve sign-in attempts per 15-minute window across all instances using atomic Redis counters. A quota outage blocks new requests. Sessions use a one-day signed HttpOnly, SameSite=Strict cookie, Secure in production. API requests are same-origin and bounded. The device's history remains accessible to anyone with access to its browser profile, including when signed out.

## Development and checks

- `npm run dev` starts Next.js.
- `npm run lint`, `npm run typecheck`, `npm test`, and `npm run build` check the source and production bundle.
- `npm start` serves the production build. Offline caching is enabled in production.
- Browser tests use Playwright against a running production server. Set LEAFLOG_URL and optionally CHROME_PATH, then run `npx playwright test tests/journal.spec.ts --workers=1`.
- Deploy from the project directory with the Vercel CLI using `vercel deploy --prod`. GitHub is a separate copy of the project.

## Provider references

[Gemini model](https://ai.google.dev/gemini-api/docs/models/gemini-3.5-flash-lite) · [Search grounding](https://ai.google.dev/gemini-api/docs/google-search) · [Pricing and free-tier eligibility](https://ai.google.dev/gemini-api/docs/pricing) · [Vercel CLI](https://vercel.com/docs/cli/deploy)

## Weekly review

Select Week for the Monday–Sunday period containing the selected journal date. Each nutrient average uses logged days for which every recorded food has a value for that nutrient. Unlogged days and incomplete totals are excluded. The day count shows the denominator. Select a daily entry to return to its journal.

Weekly totals work offline. Tap Analyze this week to send only the selected week's meal names, dates and times, food names, portions, reference descriptions, value origins and computed averages to Gemini. No photos or source URLs are included. The review stays in the current view. Analysis requires the personal session and confirmed free Google project and has a separate limit of three requests per 24 hours.
