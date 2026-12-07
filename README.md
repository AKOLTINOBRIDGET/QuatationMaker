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
- `src/domain/` — quote models, payment-plan validation, money formatting, tax policies, and calculations
- `src/services/` — Gemini integration, response validation, storage, and quote facade
- `src/state/` — observable quote store
- `src/ui/` — form, item/feature editors, preview, and recent quotation views
- `src/app-controller.js` and `src/bootstrap.js` — event orchestration and dependency wiring

## Gemini API

Select **Add Gemini API key** and paste a key from [Google AI Studio](https://aistudio.google.com/apikey). The app uses `gemini-3.5-flash-lite`, sends the key in the `x-goog-api-key` header, and keeps it in `sessionStorage`. Older demo keys in `localStorage` are migrated to session storage and removed from persistent storage.

This is demo-only: for production, route requests through a backend so the key is never exposed. The demo quotation, editing, local quote history, VAT, and printing do not require a Gemini key.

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
