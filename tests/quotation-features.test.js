import test from "node:test";
import assert from "node:assert/strict";
import { PriceCalculator } from "../src/domain/price-calculator.js";
import { Quotation } from "../src/domain/quotation.js";
import { QuoteGenerationError, GeminiResponseAdapter } from "../src/services/gemini.js";

test("calculates one-time, recurring, VAT, WHT, deposit, and balance separately", () => {
  const quote = new Quotation({
    vatEnabled: true,
    withholdingEnabled: true,
    depositPercent: 50,
    items: [
      { item: "Setup", desc: "One-time setup", qty: 1, price: 100000 },
      { item: "Hosting", desc: "Annual hosting", qty: 1, price: 50000, type: "recurring" }
    ]
  });
  const policies = new Map([
    ["none", { label: "Tax", enabled: false, calculate: () => 0 }],
    ["vat18", { label: "VAT (18%)", enabled: true, calculate: (subtotal) => subtotal * 0.18 }]
  ]);
  const totals = new PriceCalculator(policies).calculate(quote);

  assert.equal(totals.oneTimeSubtotal, 100000);
  assert.equal(totals.recurringSubtotal, 50000);
  assert.equal(totals.subtotal, 150000);
  assert.equal(totals.tax, 27000);
  assert.equal(totals.total, 177000);
  assert.equal(totals.withholding, 9000);
  assert.equal(totals.netPayable, 168000);
  assert.equal(totals.deposit, 88500);
  assert.equal(totals.balance, 88500);
});

test("adapts extended structured AI output and clamps negative amounts", () => {
  const adapter = new GeminiResponseAdapter();
  const quote = adapter.parseQuotation(JSON.stringify({
    items: [
      { item: "Setup", desc: "Initial work", qty: -2, price: -10, type: "one-time" },
      { item: "Hosting", desc: "Annual renewal", qty: 1, price: 50000, type: "recurring" },
      { item: "Testing", desc: "Browser tests", qty: 1, price: 12000, type: "one-time" },
      { item: "Training", desc: "Handover", qty: 1, price: 8000, type: "one-time" }
    ],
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
  assert.equal(quote.items[1].type, "recurring");
  assert.deepEqual(quote.exclusions, ["Content writing"]);
  assert.deepEqual(quote.assumptions, ["Client supplies copy"]);
  assert.equal(quote.depositPercent, 50);
  assert.equal(quote.validityDays, 14);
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
