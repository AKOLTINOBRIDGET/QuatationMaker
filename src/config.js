export const CONFIG = Object.freeze({
  MODEL: "gemini-3.5-flash-lite",
  ENDPOINT: "https://generativelanguage.googleapis.com/v1beta/models/",
  TIMEOUT_MS: 15000,
  VAT_RATE: 0.18,
  MIN_ITEMS: 4,
  MAX_ITEMS: 6,
  MAX_RECENT: 5,
  MAX_ITEM_NAME_CHARS: 100,
  MAX_DESCRIPTION_CHARS: 300,
  MAX_NOTES_CHARS: 1000,
  ID_SUFFIX_LENGTH: 6,
  PRICE_STEP: 1000,
  QUANTITY_STEP: 1,
  MIN_NUMBER: 0,
  FIRST_QUOTE_NUMBER: 1,
  QUOTE_NUMBER_WIDTH: 3,
  QUOTE_PREFIX: "QUO",
  HTTP_STATUS: Object.freeze({ notFound: 404, tooManyRequests: 429, unauthorized: 401, forbidden: 403 }),
  TAX_POLICY_IDS: Object.freeze({ none: "none", vat: "vat18" }),
  DEFAULT_NOTES: "Valid for 14 days. 50% deposit required.",
  STORAGE_KEYS: Object.freeze({
    apiKey: "quoteme.geminiApiKey",
    quotations: "quoteme.quotations"
  }),
  PROFESSIONS: Object.freeze([
    "Software Developer", "Designer", "Plumber", "Photographer", "Tutor", "Builder", "Other"
  ]),
  ERRORS: Object.freeze({
    key: "Check API Key",
    model: "Model unavailable",
    rate: "Rate limited",
    response: "Invalid AI response",
    network: "Network error",
    timeout: "Request timed out"
  })
});

export const RESPONSE_SCHEMA = Object.freeze({
  type: "OBJECT",
  required: ["items", "notes"],
  properties: {
    items: {
      type: "ARRAY",
      minItems: CONFIG.MIN_ITEMS,
      maxItems: CONFIG.MAX_ITEMS,
      items: {
        type: "OBJECT",
        required: ["item", "desc", "qty", "price"],
        properties: {
          item: { type: "STRING" },
          desc: { type: "STRING" },
          qty: { type: "NUMBER", minimum: CONFIG.MIN_NUMBER },
          price: { type: "NUMBER", minimum: CONFIG.MIN_NUMBER }
        }
      }
    },
    notes: { type: "STRING" }
  }
});

export const DEMO_QUOTE = Object.freeze({
  businessName: "Mukasa Tech Solutions",
  clientName: "St. Mary's School",
  description: "Website for a school, 5 pages with admin panel",
  profession: "Software Developer",
  quoteNumber: 1,
  vatEnabled: false,
  notes: CONFIG.DEFAULT_NOTES,
  items: Object.freeze([
    { item: "UI/UX Design", desc: "Design of homepage and 4 inner pages", qty: 1, price: 400000, included: true },
    { item: "Website Development", desc: "Responsive, mobile-friendly 5-page website", qty: 1, price: 1200000, included: true },
    { item: "Admin Panel", desc: "Content management dashboard and setup", qty: 1, price: 600000, included: true },
    { item: "Training & Handover", desc: "Admin training, documentation and launch support", qty: 1, price: 250000, included: true }
  ])
});
