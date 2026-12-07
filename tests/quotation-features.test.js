import test from "node:test";
import assert from "node:assert/strict";
import { CONFIG } from "../src/config.js";
import { PriceCalculator } from "../src/domain/price-calculator.js";
import { Quotation } from "../src/domain/quotation.js";
import { validatePaymentStages } from "../src/domain/payment-plan.js";
import { QuoteService } from "../src/services/quote-service.js";
import { QuoteRepository } from "../src/services/browser-storage.js";
import {
  QuoteGenerationError, DemoQuoteGenerator, GeminiQuoteGenerator, GeminiResponseAdapter
} from "../src/services/gemini.js";

const policies = new Map([
  ["none", { label: "Tax", enabled: false, calculate: () => 0 }],
  ["vat18", { label: "VAT (18%)", enabled: true, calculate: (subtotal) => subtotal * 0.18 }]
]);

test("keeps recurring charges and package alternatives outside the project total", () => {
  const quote = new Quotation({
    vatEnabled: true,
    withholdingEnabled: true,
    items: [
      { item: "Setup", desc: "One-time setup", qty: 1, price: 100000 },
      { item: "Hosting", desc: "Annual hosting", qty: 1, price: 50000, type: "recurring" }
    ],
    packages: {
      enabled: true,
      selectedPackageId: "basic",
      options: [
        { id: "basic", name: "Basic", price: 800000 },
        { id: "premium", name: "Premium", price: 2500000 }
      ]
    }
  });
  const totals = new PriceCalculator(policies).calculate(quote);

  assert.equal(quote.items.length, 1);
  assert.equal(quote.recurringCosts.length, 1);
  assert.equal(totals.subtotal, 100000);
  assert.equal(totals.tax, 18000);
  assert.equal(totals.total, 118000);
  assert.equal(totals.withholding, 6000);
  assert.equal(totals.netPayable, 112000);
  assert.equal(totals.deposit, 59000);
  assert.equal(totals.balance, 59000);
});

test("calculates 50/30/20 payment stages from the final quotation total", () => {
  const quote = new Quotation({
    items: [{ item: "Project", desc: "Work", qty: 1, price: 2000000 }],
    paymentArrangement: "milestones",
    paymentStages: [
      { name: "Deposit", percentage: 50, due: "Before work begins" },
      { name: "Milestone", percentage: 30, due: "After design approval" },
      { name: "Final", percentage: 20, due: "Before delivery" }
    ]
  });
  const totals = new PriceCalculator(policies).calculate(quote);

  assert.deepEqual(totals.paymentStages.map((stage) => stage.amount), [
    1000000, 600000, 400000
  ]);
  assert.equal(totals.deposit, totals.paymentStages[0].amount);
  assert.equal(totals.balance, 1000000);
  assert.doesNotThrow(() => validatePaymentStages(quote.paymentStages));
  assert.throws(() => validatePaymentStages([
    { name: "Deposit", percentage: 50, due: "Before work begins" },
    { name: "Final", percentage: 40, due: "Upon completion" }
  ]), /must total 100%/);
});

test("adapts AI recurring costs separately and clamps negative amounts", () => {
  const adapter = new GeminiResponseAdapter();
  const quote = adapter.parseQuotation(JSON.stringify({
    items: [
      { item: "Setup", desc: "Initial work", qty: -2, price: -10, type: "one-time" },
      { item: "Testing", desc: "Browser tests", qty: 1, price: 12000, type: "one-time" },
      { item: "Training", desc: "Handover", qty: 1, price: 8000, type: "one-time" },
      { item: "Design", desc: "Page designs", qty: 1, price: 30000, type: "one-time" }
    ],
    recurringCosts: [{
      description: "Annual hosting",
      amount: 50000,
      frequency: "Annually",
      customFrequency: ""
    }],
    notes: "Estimate only",
    exclusions: ["Content writing"],
    assumptions: ["Client supplies copy"],
    timeline: "Four weeks",
    paymentTerms: "50% deposit",
    validityDays: 14,
    depositPercent: 50
  }));

  assert.equal(quote.items[0].qty, 0);
  assert.equal(quote.items[0].price, 0);
  assert.equal(quote.recurringCosts[0].frequency, "Annually");
  assert.equal(quote.recurringCosts[0].amount, 50000);
  assert.deepEqual(quote.exclusions, ["Content writing"]);
  assert.equal(quote.depositPercent, 50);
  assert.equal(quote.validityDays, 14);
});

test("normalizes quotations saved before payment, acceptance, and package fields existed", () => {
  const quote = new Quotation({
    depositPercent: 40,
    items: [{ item: "Hosting", desc: "Monthly hosting", qty: 1, price: 20000, type: "recurring" }]
  });

  assert.equal(quote.paymentStages[0].percentage, 40);
  assert.equal(quote.paymentStages[1].percentage, 60);
  assert.equal(quote.recurringCostsEnabled, true);
  assert.equal(quote.acceptanceEnabled, true);
  assert.equal(quote.packages.enabled, false);
  assert.equal(quote.status, CONFIG.QUOTE_STATUSES.draft);
  assert.equal(quote.recurringCosts[0].frequency, "Monthly");
});

test("rejects AI items without a recognized cost frequency", () => {
  const adapter = new GeminiResponseAdapter();
  const payload = {
    items: Array.from({ length: 4 }, (_, index) => ({
      item: `Item ${index}`,
      desc: "Work",
      qty: 1,
      price: 1000,
      type: index === 0 ? "monthly-ish" : "one-time"
    })),
    notes: "",
    exclusions: [],
    assumptions: [],
    timeline: "",
    paymentTerms: "",
    validityDays: 14,
    depositPercent: 50
  };

  assert.throws(
    () => adapter.validateQuotation(payload),
    (error) => error instanceof QuoteGenerationError && error.type === "response"
  );
});

test("adapts refined items and recurring costs without accepting invalid output", () => {
  const adapter = new GeminiResponseAdapter();
  const quote = adapter.parseRefinement(JSON.stringify({
    items: [{
      item: "Reduced design scope",
      desc: "Two revision rounds",
      qty: -1,
      price: -500,
      type: "one-time"
    }],
    recurringCosts: [],
    notes: "Removed optional revisions."
  }));

  assert.equal(quote.items[0].qty, 0);
  assert.equal(quote.items[0].price, 0);
  assert.deepEqual(quote.recurringCosts, []);
  assert.equal(quote.notes, "Removed optional revisions.");
  assert.throws(() => adapter.parseRefinement(JSON.stringify({
    items: [],
    recurringCosts: [],
    notes: ""
  })), (error) => error instanceof QuoteGenerationError && error.type === "response");
});

test("refines the current quote while preserving quote settings and item selections", async () => {
  const original = new Quotation({
    businessName: "Mukasa Tech",
    profession: "Software Developer",
    description: "School website",
    vatEnabled: true,
    notes: "Original note",
    recurringCosts: [{
      description: "Annual hosting",
      amount: 100000,
      frequency: "Annually"
    }],
    items: [
      { item: "Design", desc: "Website design", qty: 1, price: 500000, included: false },
      { item: "Development", desc: "Website build", qty: 1, price: 2000000 }
    ],
    packages: {
      enabled: true,
      options: [{ id: "basic", name: "Basic", price: 1000000 }],
      selectedPackageId: "basic"
    }
  });
  let state = original;
  const store = {
    getState: () => state,
    dispatch: (quote) => { state = quote; }
  };
  const service = new QuoteService({
    repository: {},
    store,
    generatorFactory: () => ({
      refine: async ({ instruction, quote }) => {
        assert.equal(instruction, "make it cheaper and add maintenance");
        assert.equal(quote, original);
        return {
          items: [
            { item: "Design", desc: "Reduced website design", qty: 1, price: 300000 },
            { item: "Development", desc: "Updated school website", qty: 1, price: 1500000 }
          ],
          recurringCosts: [{
            description: "Annual maintenance",
            amount: 240000,
            frequency: "Annually"
          }],
          notes: "Reduced scope and added annual maintenance."
        };
      }
    }),
    calculator: {}
  });

  const revised = await service.refineQuote("  make it cheaper and add maintenance  ");

  assert.equal(revised.businessName, "Mukasa Tech");
  assert.equal(revised.taxPolicyId, "vat18");
  assert.equal(revised.packages.selectedPackageId, "basic");
  assert.equal(revised.items[0].included, false);
  assert.equal(revised.items[1].price, 1500000);
  assert.equal(revised.recurringCostsEnabled, true);
  assert.equal(revised.recurringCosts[0].description, "Annual maintenance");
  assert.equal(revised.notes, "Reduced scope and added annual maintenance.");
  assert.equal(state, revised);
});

test("includes the current scope and profession checklist in the refinement prompt", () => {
  const generator = new GeminiQuoteGenerator({
    responseAdapter: new GeminiResponseAdapter(),
    fetchImpl: async () => { throw new Error("Not used in this test."); }
  });
  const quote = new Quotation({
    profession: "Software Developer",
    description: "School website",
    items: [{ item: "Hosting setup", desc: "Initial setup", qty: 1, price: 100000 }]
  });
  const payload = generator.createRefinementPayload({
    instruction: "Add annual maintenance",
    quote
  });
  const prompt = payload.contents[0].parts[0].text;

  assert.equal(payload.generationConfig.responseMimeType, "application/json");
  assert.equal(payload.generationConfig.responseSchema.properties.items.maxItems, 12);
  assert.match(prompt, /Hosting setup/);
  assert.match(prompt, /Domain name and annual hosting/);
  assert.match(prompt, /Add annual maintenance/);
});

test("sends structured refinement through the same-origin proxy without a browser key", async () => {
  const response = {
    candidates: [{
      content: {
        parts: [{
          text: JSON.stringify({
            items: [{
              item: "Website maintenance",
              desc: "Monthly updates and support",
              qty: 1,
              price: 120000,
              type: "one-time"
            }],
            recurringCosts: [],
            notes: "Maintenance added."
          })
        }]
      }
    }]
  };
  let requestUrl = "";
  let requestOptions;
  const generator = new GeminiQuoteGenerator({
    responseAdapter: new GeminiResponseAdapter(),
    fetchImpl: async (url, options) => {
      requestUrl = url;
      requestOptions = options;
      return { ok: true, json: async () => response };
    }
  });

  const refined = await generator.refine({
    instruction: "Add maintenance",
    quote: new Quotation({
      profession: "Software Developer",
      description: "School website",
      items: [{ item: "Website", desc: "School site", qty: 1, price: 1000000 }]
    })
  });
  const body = JSON.parse(requestOptions.body);

  assert.equal(requestUrl, CONFIG.API_URL);
  assert.equal(requestOptions.headers["x-goog-api-key"], undefined);
  assert.equal(body.generationConfig.responseSchema.properties.items.maxItems, 12);
  assert.equal(refined.items[0].item, "Website maintenance");
  assert.equal(refined.notes, "Maintenance added.");
});

test("includes a bounded API error detail in rejected generation messages", async () => {
  const generator = new GeminiQuoteGenerator({
    responseAdapter: new GeminiResponseAdapter(),
    fetchImpl: async () => new Response(JSON.stringify({
      error: { message: "Invalid response schema" }
    }), { status: 400 })
  });

  await assert.rejects(
    generator.generate({
      profession: "Software Developer",
      description: "A school website"
    }),
    /AI request rejected: Invalid response schema/
  );
});

test("leaves the quote untouched when AI refinement fails", async () => {
  const original = new Quotation({
    items: [{ item: "Website", desc: "School site", qty: 1, price: 1000000 }]
  });
  let state = original;
  const service = new QuoteService({
    repository: {},
    store: {
      getState: () => state,
      dispatch: (quote) => { state = quote; }
    },
    generatorFactory: () => ({
      refine: async () => { throw new Error("Network error"); }
    }),
    calculator: {}
  });

  await assert.rejects(service.refineQuote("make it cheaper"), /Network error/);
  assert.equal(state, original);
});

test("adapts structured budget-fit output and explanation", () => {
  const adapter = new GeminiResponseAdapter();
  const result = adapter.validateBudgetFit({
    items: [{
      item: "Reduced website",
      desc: "Core pages only",
      qty: 1,
      price: 1800000,
      type: "one-time"
    }],
    explanation: "Removed the optional gallery and reduced revisions."
  });

  assert.equal(result.items[0].price, 1800000);
  assert.match(result.explanation, /Removed the optional gallery/);
  assert.throws(() => adapter.validateBudgetFit({
    items: [],
    explanation: "No items."
  }), (error) => error instanceof QuoteGenerationError && error.type === "response");
});

test("fits within the one-time subtotal budget and reports removed items", async () => {
  const original = new Quotation({
    vatEnabled: true,
    notes: "Terms remain unchanged.",
    recurringCosts: [{
      description: "Annual hosting",
      amount: 150000,
      frequency: "Annually"
    }],
    items: [
      { item: "Design", desc: "Full design", qty: 1, price: 500000 },
      { item: "Development", desc: "Full build", qty: 1, price: 2000000 },
      { item: "Photo gallery", desc: "Optional gallery", qty: 1, price: 700000 }
    ]
  });
  let state = original;
  const service = new QuoteService({
    repository: {},
    store: {
      getState: () => state,
      dispatch: (quote) => { state = quote; }
    },
    generatorFactory: () => ({
      fitBudget: async ({ budget, quote }) => {
        assert.equal(budget, 2000000);
        assert.equal(quote, original);
        return {
          items: [
            { item: "Design", desc: "Core design", qty: 1, price: 400000 },
            { item: "Development", desc: "Core build", qty: 1, price: 1500000 }
          ],
          explanation: "Removed the optional photo gallery and reduced the design scope."
        };
      }
    }),
    calculator: new PriceCalculator(policies)
  });

  const revised = await service.fitBudget("2000000");

  assert.equal(new PriceCalculator(policies).calculate(revised).subtotal, 1900000);
  assert.equal(revised.taxPolicyId, "vat18");
  assert.equal(revised.recurringCosts[0].amount, 150000);
  assert.equal(revised.notes, "Terms remain unchanged.");
  assert.match(revised.budgetFitSummary, /Photo gallery/);
  assert.match(revised.budgetFitSummary, /reduced the design scope/);
  assert.equal(state, revised);
});

test("rejects an over-budget AI result without changing the quote", async () => {
  const original = new Quotation({
    items: [{ item: "Website", desc: "School site", qty: 1, price: 1000000 }]
  });
  let state = original;
  const service = new QuoteService({
    repository: {},
    store: {
      getState: () => state,
      dispatch: (quote) => { state = quote; }
    },
    generatorFactory: () => ({
      fitBudget: async () => ({
        items: [{ item: "Website", desc: "School site", qty: 1, price: 1500000 }],
        explanation: "The scope was reduced."
      })
    }),
    calculator: new PriceCalculator(policies)
  });

  await assert.rejects(service.fitBudget(1000000), /above the.*budget/);
  assert.equal(state, original);
});

test("falls back to the demo quote when initial AI generation fails", async () => {
  const original = new Quotation({ businessName: "Current business" });
  let state = original;
  const service = new QuoteService({
    repository: {},
    store: {
      getState: () => state,
      dispatch: (quote) => { state = quote; }
    },
    generatorFactory: () => ({
      generate: async () => { throw new QuoteGenerationError("rate"); }
    }),
    fallbackGenerator: new DemoQuoteGenerator(),
    calculator: new PriceCalculator(policies)
  });

  const quote = await service.generateQuote({ description: "School website" });

  assert.equal(quote.items.length, 4);
  assert.equal(quote.businessName, "Current business");
  assert.equal(service.generationWarning, "Rate limited");
  assert.equal(state, quote);
});

test("includes the budget, UGX profession checklist, and explanation contract", () => {
  const generator = new GeminiQuoteGenerator({
    responseAdapter: new GeminiResponseAdapter(),
    fetchImpl: async () => { throw new Error("Not used in this test."); }
  });
  const payload = generator.createBudgetFitPayload({
    budget: 3000000,
    quote: new Quotation({
      profession: "Software Developer",
      description: "School website",
      items: [{ item: "Website", desc: "School site", qty: 1, price: 2450000 }]
    })
  });
  const prompt = payload.contents[0].parts[0].text;

  assert.equal(payload.generationConfig.responseSchema.required.includes("explanation"), true);
  assert.match(prompt, /Client budget: UGX 3000000/);
  assert.match(prompt, /Domain name and annual hosting/);
  assert.match(prompt, /name the original items/);
});

test("persists valid statuses for saved quotations and rejects invalid updates", () => {
  const values = new Map();
  const storage = {
    getItem: (key) => values.get(key) || null,
    setItem: (key, value) => values.set(key, value)
  };
  const repository = new QuoteRepository(storage);
  const saved = repository.save({
    id: "quote-status-test",
    quoteNumber: 7,
    items: []
  });

  for (const status of Object.values(CONFIG.QUOTE_STATUSES)) {
    assert.equal(repository.updateStatus(saved.id, status).status, status);
  }
  assert.equal(repository.getById(saved.id).status, CONFIG.QUOTE_STATUSES.rejected);
  assert.throws(() => repository.updateStatus(saved.id, "pending"), /not valid/);
  assert.throws(() => repository.updateStatus("missing-quote", "sent"), /not found/);
});
