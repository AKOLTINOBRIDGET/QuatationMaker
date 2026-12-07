# QuoteMe

QuoteMe helps Ugandan freelancers turn a plain-language job description into an editable, professional quotation.

## Run locally

```sh
npm install
npm run dev
```

Open the local URL printed by Vite. Run `npm run build` to generate Tailwind CSS and create the production bundle in `dist/`.

## Project layout

- `index.html` — app shell and semantic markup
- `styles/input.css` — Tailwind directives and application styles
- `styles/output.css` — generated Tailwind CSS; do not edit directly
- `styles/print.css` — A4 print-only rules
- `src/config.js` — API, profession, storage, and feature configuration
- `src/domain/` — quote models, money formatting, tax policies, and calculations
- `src/services/` — Gemini integration, response validation, storage, and quote facade
- `src/state/` — observable quote store
- `src/ui/` — form, item editor, preview, and recent quotation views
- `src/app-controller.js` and `src/bootstrap.js` — event orchestration and dependency wiring

## Gemini API

Select **Add Gemini API key** and paste a key from [Google AI Studio](https://aistudio.google.com/apikey). The app uses `gemini-3.5-flash-lite`, sends the key in the `x-goog-api-key` header, and keeps it in `sessionStorage`. Older demo keys in `localStorage` are migrated to session storage and removed from persistent storage.

This is demo-only: for production, route requests through a backend so the key is never exposed. The demo quotation, editing, local quote history, VAT, and printing do not require a Gemini key.

## Features

- Gemini-generated structured quotation suggestions with UGX prices
- Four-item demo quote for offline walkthroughs
- Profession-specific reminders for commonly forgotten costs
- Editable one-time and recurring items, with recurring costs totaled separately
- Quote validity, payment terms, deposit calculation, exclusions, assumptions, and acceptance lines
- Optional 18% VAT and estimated 6% withholding deduction, plus an EFRIS reminder
- Live A4 preview with business/client contact details and scope terms
- Local quotation history with incremental `QUO-001`, `QUO-002` references
- Request timeout, JSON validation, and actionable API error messages

Recurring totals include the first stated billing period only. Withholding is an estimate, not tax advice; confirm applicability and the calculation base with the client or a tax adviser. Currency selection, package comparisons, and sharing/export options are not part of this version.
