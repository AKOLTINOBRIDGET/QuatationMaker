export const CONFIG = Object.freeze({
  MODEL: "gemini-3.5-flash-lite",
  ENDPOINT: "https://generativelanguage.googleapis.com/v1beta/models/",
  TIMEOUT_MS: 15000,
  VAT_RATE: 0.18,
  WHT_RATE: 0.06,
  DEFAULT_VALIDITY_DAYS: 14,
  MAX_VALIDITY_DAYS: 90,
  MIN_ITEMS: 4,
  MAX_ITEMS: 6,
  MAX_RECENT: 5,
  MAX_ITEM_NAME_CHARS: 100,
  MAX_DESCRIPTION_CHARS: 300,
  MAX_NOTES_CHARS: 1000,
  MAX_TERMS_CHARS: 1000,
  MAX_LIST_ITEMS: 12,
  ID_SUFFIX_LENGTH: 6,
  PRICE_STEP: 1000,
  QUANTITY_STEP: 1,
  MIN_NUMBER: 0,
  FIRST_QUOTE_NUMBER: 1,
  QUOTE_NUMBER_WIDTH: 3,
  QUOTE_PREFIX: "QUO",
  HTTP_STATUS: Object.freeze({ notFound: 404, tooManyRequests: 429, unauthorized: 401, forbidden: 403 }),
  TAX_POLICY_IDS: Object.freeze({ none: "none", vat: "vat18" }),
  ITEM_TYPES: Object.freeze({ oneTime: "one-time", recurring: "recurring" }),
  DEFAULT_NOTES: "",
  DEFAULT_PAYMENT_TERMS: "50% deposit to begin; balance due on completion.",
  DEFAULT_TERMS: "Work outside the agreed scope will be quoted separately.",
  PROFESSION_CONSIDERATIONS: Object.freeze({
    "Software Developer": Object.freeze([
      "Domain name and annual hosting",
      "SSL, deployment and setup",
      "Testing, training and documentation",
      "Maintenance/support period and third-party fees"
    ]),
    Designer: Object.freeze([
      "Revision rounds and editable source files",
      "Licensed fonts and stock images",
      "Additional export formats"
    ]),
    Photographer: Object.freeze([
      "Travel and additional shooting hours",
      "Editing time and printing",
      "Usage rights and licensing"
    ]),
    Plumber: Object.freeze([
      "Materials, transport and labour",
      "Equipment hire and contingency",
      "Site clean-up"
    ]),
    Builder: Object.freeze([
      "Materials, transport and labour",
      "Equipment hire and contingency",
      "Site clean-up"
    ]),
    Tutor: Object.freeze([
      "Learning materials and travel",
      "Assessment and progress reporting",
      "Make-up sessions"
    ]),
    Other: Object.freeze([
      "Travel, materials and third-party costs",
      "Revisions or additional work",
      "Ongoing support or maintenance"
    ])
  }),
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
  required: [
    "items", "notes", "exclusions", "assumptions",
    "timeline", "paymentTerms", "validityDays", "depositPercent"
  ],
  properties: {
    items: {
      type: "ARRAY",
      minItems: CONFIG.MIN_ITEMS,
      maxItems: CONFIG.MAX_ITEMS,
      items: {
        type: "OBJECT",
        required: ["item", "desc", "qty", "price", "type"],
        properties: {
          item: { type: "STRING" },
          desc: { type: "STRING" },
          qty: { type: "NUMBER", minimum: CONFIG.MIN_NUMBER },
          price: { type: "NUMBER", minimum: CONFIG.MIN_NUMBER },
          type: { type: "STRING", enum: Object.values(CONFIG.ITEM_TYPES) }
        }
      }
    },
    notes: { type: "STRING" },
    exclusions: { type: "ARRAY", items: { type: "STRING" } },
    assumptions: { type: "ARRAY", items: { type: "STRING" } },
    timeline: { type: "STRING" },
    paymentTerms: { type: "STRING" },
    validityDays: {
      type: "NUMBER",
      minimum: 1,
      maximum: CONFIG.MAX_VALIDITY_DAYS
    },
    depositPercent: { type: "NUMBER", minimum: 0, maximum: 100 }
  }
});

export const DEMO_QUOTE = Object.freeze({
  businessName: "Mukasa Tech Solutions",
  clientName: "St. Mary's School",
  description: "Website for a school, 5 pages with admin panel",
  profession: "Software Developer",
  quoteNumber: 1,
  vatEnabled: false,
  validityDays: CONFIG.DEFAULT_VALIDITY_DAYS,
  depositPercent: 50,
  paymentTerms: CONFIG.DEFAULT_PAYMENT_TERMS,
  timeline: "6 weeks",
  exclusions: ["Content writing", "Third-party SMS or payment fees"],
  assumptions: ["Client supplies logo and website content"],
  termsAndConditions: CONFIG.DEFAULT_TERMS,
  withholdingEnabled: false,
  notes: "Recurring costs are billed annually; the total includes the first year.",
  items: Object.freeze([
    { item: "UI/UX Design", desc: "Design of homepage and 4 inner pages", qty: 1, price: 400000, included: true },
    { item: "Website Development", desc: "Responsive, mobile-friendly 5-page website", qty: 1, price: 1200000, included: true },
    { item: "Admin panel & training", desc: "Content management setup, admin training and handover", qty: 1, price: 850000, included: true },
    { item: "Hosting & domain renewal", desc: "Annual hosting and domain renewal (recurring)", qty: 1, price: 250000, type: "recurring", included: true }
  ])
});
