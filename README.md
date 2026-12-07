# QuoteMe

QuoteMe helps Ugandan freelancers turn a plain-language job description into a clear, editable quotation. Gemini can suggest line items and UGX prices, refine the scope, or fit a quote to a client budget.

## What it does

- Generates a quotation from a job description, with profession-specific reminders for commonly forgotten costs.
- Separates one-time work from recurring charges such as annual hosting.
- Supports AI refinement and budget-fit suggestions while keeping the current quote if those requests fail.
- Calculates totals, optional VAT and estimated withholding, payment stages, deposit, and balance.
- Includes validity dates, payment terms, assumptions, exclusions, and a client acceptance section.
- Offers comparison-only service packages, A4 preview and printing, and saved-quote statuses.
- Saves quotations in the browser for local use; no account or cloud sync is provided.
- Loads a four-item demo quotation when initial AI generation is unavailable.

## Requirements

- Node.js 20.19+ or 22.12+
- npm
- Netlify CLI for local Gemini/Function testing

## Quick start: demo and frontend

```sh
npm install
npm run dev
```

Open the local URL printed by Vite. This runs the frontend only; AI requests need the Netlify Function and will use the demo fallback if the function is unavailable.

Run the automated tests and production build with:

```sh
npm test
npm run build
```

## Run the Netlify Function locally

The browser sends requests to `/api/generate`. Netlify Dev serves that endpoint and the Vite app together.

1. Install the CLI and link this folder to your Netlify site:

   ```sh
   npm install --global netlify-cli
   netlify login
   netlify link
   ```

2. Copy the example environment file and edit it locally. In PowerShell:

   ```powershell
   Copy-Item .env.example .env
   ```

   Set `GEMINI_API_KEY` in `.env`. Keep `ALLOWED_ORIGINS=http://localhost:8888` for local testing.

3. Start Netlify Dev:

   ```sh
   netlify dev
   ```

The app is served at `http://localhost:8888`. To check the function directly in PowerShell:

```powershell
curl.exe -X POST http://localhost:8888/api/generate `
  -H "Content-Type: application/json" `
  -H "Origin: http://localhost:8888" `
  --data-raw '{"contents":[{"parts":[{"text":"Say hi"}]}],"generationConfig":{"responseMimeType":"application/json"}}'
```

## Deploy to Netlify

Connect the repository to a Netlify site, or deploy it with the Netlify CLI. The checked-in `netlify.toml` configures the build command, `dist` publish directory, Functions directory, and local dev server.

In **Project configuration → Environment variables**, add:

| Variable | Required | Purpose |
| --- | --- | --- |
| `GEMINI_API_KEY` | Yes | Server-side Google Gemini API key |
| `GEMINI_MODEL` | No | Model override; defaults to `gemini-3.5-flash-lite` |
| `ALLOWED_ORIGINS` | Usually no | Comma-separated additional origins, such as `https://quotes.example.com` |

Make sure `GEMINI_API_KEY` is available to **Functions**. Netlify provides `URL` for the site’s canonical origin; add custom domains or deploy-preview origins to `ALLOWED_ORIGINS` when needed. Redeploy after changing environment variables. Do not put secrets in `netlify.toml`, frontend code, or a committed file.

Netlify Functions read these values through `process.env`. See [Netlify’s environment-variable documentation](https://docs.netlify.com/build/functions/environment-variables/).

## API and fallback behavior

The Function at [`netlify/functions/generate.mjs`](netlify/functions/generate.mjs) forwards requests to Gemini and keeps the API key out of the browser. It accepts POST requests from configured origins, rejects malformed or oversized requests (over 5,000 characters), caps output at 2,048 tokens, and times out the upstream request.

- Initial generation falls back to the demo quotation on network, model, rate-limit, or invalid-response errors.
- Refinement and budget-fit errors are shown to the user; they do not overwrite the current quote.
- A `429` response is shown as **Rate limited**. Server and network failures are shown as **Server busy**.
- Provider error details are shown when available; empty upstream error bodies are replaced with a JSON diagnostic and the upstream status.

The origin check, body limit, and token cap are safeguards, not full rate limiting. An HTTP `Origin` header can be forged by non-browser clients. Before making the endpoint public, add a shared rate limiter backed by an atomic store or a gateway/WAF rule, and configure a Gemini quota or budget alert. A process-local counter is not reliable across serverless instances.

## Project structure

```text
index.html                 App markup
src/
  app-controller.js        UI event coordination
  bootstrap.js             Dependency wiring
  config.js                App and AI request configuration
  domain/                  Quote models, validation, and calculations
  services/                Gemini client, persistence, and quote service
  state/                   Observable quote state
  ui/                      Forms, editors, preview, and saved quotes
styles/
  input.css                Source styles
  output.css               Generated CSS; do not edit directly
  print.css                Print layout
netlify/
  functions/generate.mjs   Gemini proxy
netlify.toml               Netlify build and dev configuration
tests/                     Node.js tests
```

## Important notes

- Saved quotations are stored in browser `localStorage`; clearing browser data removes them.
- AI prices are suggestions, not guaranteed market rates.
- VAT and withholding features are estimates and are not tax advice. Confirm applicability with a qualified adviser.
- Recurring costs and package alternatives are displayed separately from the one-time project total.
- The app does not currently provide accounts, cloud backups, invoices, or a persistent rate limiter.
