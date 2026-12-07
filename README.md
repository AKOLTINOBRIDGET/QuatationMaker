# QuoteMe

QuoteMe helps Ugandan freelancers turn a plain-language job description into an editable, professional quotation.

## Run locally

```sh
npm install
npm install --global netlify-cli
netlify login
netlify link
```

Copy `.env.example` to `.env`, add your Gemini key, and run `netlify dev`. Netlify Dev serves the app and `/api/generate` together at `http://localhost:8888`. The allowed local origin is configured in the example file. Never commit `.env` or paste a real key into source control or chat.

`npm run dev` starts only the Vite frontend; without Netlify Dev, AI calls use the demo fallback. Run `npm run build` to generate Tailwind CSS and create the production bundle in `dist/`.

## Project layout

- `index.html` — app shell and semantic markup
- `styles/input.css` — Tailwind directives and application styles
- `styles/output.css` — generated Tailwind CSS; do not edit directly
- `styles/print.css` — A4 print-only rules
- `src/config.js` — proxy URL, profession, storage, and feature configuration
- `src/domain/` — quote models, payment-plan validation, money formatting, tax policies, and calculations
- `src/services/` — Gemini proxy client, response validation, storage, and quote facade
- `netlify/functions/generate.mjs` — server-side Gemini proxy
- `netlify.toml` — Netlify build, function, and local development configuration
- `src/state/` — observable quote store
- `src/ui/` — form, item/feature editors, preview, and recent quotation views
- `src/app-controller.js` and `src/bootstrap.js` — event orchestration and dependency wiring

## Gemini proxy setup

The browser posts to `/api/generate`; the Netlify Function adds the server-side `x-goog-api-key` header and forwards the request to Gemini. The browser does not need or store an API key. The server defaults to `gemini-3.5-flash-lite`; set `GEMINI_MODEL` to override it.

1. Get a key from [Google AI Studio](https://aistudio.google.com/apikey).
2. In Netlify, open **Project configuration → Environment variables** and add `GEMINI_API_KEY`. Make sure its scope includes **Functions**. Optionally add `GEMINI_MODEL` and `ALLOWED_ORIGINS` (comma-separated origins such as `https://your-site.netlify.app,https://quotes.example.com`). Netlify provides `URL` for the canonical site origin; explicitly allow custom domains or deploy-preview domains when needed.
3. Connect the repository to Netlify or deploy with the CLI (`netlify deploy --prod`). Redeploy after changing variables; Function environment values are applied to new deploys.

For local development, create `.env` from `.env.example`, set `GEMINI_API_KEY`, and keep `ALLOWED_ORIGINS=http://localhost:8888`. The Netlify CLI reads local `.env` files; authenticate and link the project before running `netlify dev`. Do not put secrets in `netlify.toml`, which is committed.

Test locally in PowerShell:

```powershell
curl.exe -X POST http://localhost:8888/api/generate `
  -H "Content-Type: application/json" `
  -H "Origin: http://localhost:8888" `
  --data-raw '{"contents":[{"parts":[{"text":"Say hi"}]}],"generationConfig":{"responseMimeType":"application/json"}}'
```

The function rejects non-POST requests, unapproved or missing origins, malformed JSON, and request bodies over 5,000 characters. It overrides `maxOutputTokens` to 2,048 and has an upstream timeout. Generation failures leave the built-in demo quote available; refinement and budget-fit failures leave the current quote unchanged. HTTP 429 responses are surfaced as **Rate limited**, and server/network failures as **Server busy**.

These are guardrails, not complete rate limiting: an `Origin` header can be forged by non-browser clients, and an in-memory counter would not be reliable across serverless instances. Before public launch:

1. Choose a shared rate-limit store that supports atomic counters and expiry (for example, a managed Redis service) or a gateway/WAF rule supported by your Netlify plan.
2. Put its credentials in Netlify Function-scoped environment variables, never in the frontend or `netlify.toml`.
3. Check a trusted user identity or Netlify-provided client IP against a fixed-window or sliding-window limit before calling Gemini. Return HTTP 429 and a `Retry-After` header when the limit is exceeded.
4. Configure a Gemini budget/quota alert as a second line of defense.

Do not use a process-local `Map` for production limits or rely on origin checks alone to protect API quota.

## Features

- Gemini-generated structured quotation suggestions with UGX prices
- Gemini refinement of the current items from natural-language instructions, with profession reminders included in the prompt
- Budget-fit mode that adjusts one-time scope to a UGX cap, verifies the subtotal, and records the removed scope and AI explanation
- Four-item demo quote for offline walkthroughs
- Profession-specific reminders for commonly forgotten costs
- Editable one-time items plus a separate recurring-cost editor with billing frequencies
- Preset or custom payment stages with 100% validation and live UGX amounts
- Live deposit calculator synchronized with the first payment stage
- Optional alternative service packages, with selected/recommended badges and no package-price summation
- Quote validity, balance due date, exclusions, assumptions, and optional client acceptance block
- Optional 18% VAT and estimated 6% withholding deduction, plus an EFRIS reminder
- Live A4 preview with business/client contact details and scope terms
- Local quotation history with incremental `QUO-001`, `QUO-002` references
- Saved-quote status tracking: Draft, Sent, Accepted, or Rejected
- Request timeout, JSON validation, and actionable API error messages

Recurring charges are shown separately and excluded from the one-time quotation total. Package prices are alternatives and excluded from that total; the selected package is highlighted only. Withholding is an estimate, not tax advice; confirm applicability and the calculation base with the client or a tax adviser. Currency selection, invoice conversion, and sharing/export options are not part of this version.
