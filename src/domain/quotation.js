import { CONFIG } from "../config.js";
import { createId } from "./format.js";

const DEFAULT_QUOTE = Object.freeze({
  businessName: "",
  businessPhone: "",
  businessEmail: "",
  businessTin: "",
  clientName: "",
  clientPhone: "",
  clientEmail: "",
  description: "",
  profession: CONFIG.PROFESSIONS[0],
  quoteNumber: CONFIG.FIRST_QUOTE_NUMBER,
  status: CONFIG.QUOTE_STATUSES.draft,
  notes: CONFIG.DEFAULT_NOTES,
  budgetFitSummary: "",
  validityDays: CONFIG.DEFAULT_VALIDITY_DAYS,
  depositPercent: CONFIG.DEFAULT_DEPOSIT_PERCENT,
  paymentArrangement: CONFIG.PAYMENT_ARRANGEMENTS.depositBalance,
  paymentTerms: CONFIG.DEFAULT_PAYMENT_TERMS,
  balanceDueDate: "",
  timeline: "",
  exclusions: [],
  assumptions: [],
  termsAndConditions: CONFIG.DEFAULT_TERMS,
  withholdingEnabled: false,
  recurringCostsEnabled: false,
  acceptanceEnabled: true,
  packages: { enabled: false, options: [], selectedPackageId: null }
});

function isValidDateInput(value) {
  return typeof value === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    !Number.isNaN(new Date(`${value}T12:00:00`).getTime());
}

/** A quotation line with normalized quantities and inclusion state. */
export class LineItem {
  constructor(data = {}) {
    this.item = String(data.item || "");
    this.desc = String(data.desc || "");
    this.qty = Math.max(CONFIG.MIN_NUMBER, Number(data.qty) || CONFIG.MIN_NUMBER);
    this.price = Math.max(CONFIG.MIN_NUMBER, Number(data.price) || CONFIG.MIN_NUMBER);
    this.type = Object.values(CONFIG.ITEM_TYPES).includes(data.type)
      ? data.type
      : CONFIG.ITEM_TYPES.oneTime;
    this.included = data.included !== false;
  }
}

/** A recurring charge kept outside the one-time quotation total. */
export class RecurringCost {
  constructor(data = {}) {
    this.description = String(data.description || "");
    this.amount = Math.max(CONFIG.MIN_NUMBER, Number(data.amount) || CONFIG.MIN_NUMBER);
    this.frequency = CONFIG.RECURRING_FREQUENCIES.includes(data.frequency)
      ? data.frequency
      : "Custom";
    this.customFrequency = this.frequency === "Custom"
      ? String(data.customFrequency || "")
      : "";
  }
}

/** A staged payment term whose amount is calculated from the quote total. */
export class PaymentStage {
  constructor(data = {}) {
    this.name = String(data.name || "");
    this.percentage = Math.min(100, Math.max(0, Number(data.percentage) || 0));
    this.due = String(data.due || "");
  }
}

/** A package option; package price is never included in the itemized total. */
export class ServicePackage {
  constructor(data = {}) {
    this.id = String(data.id || createId());
    this.name = String(data.name || "");
    this.description = String(data.description || "");
    this.features = Array.isArray(data.features) ? [...data.features] : [];
    this.price = Math.max(CONFIG.MIN_NUMBER, Number(data.price) || CONFIG.MIN_NUMBER);
    this.recommended = Boolean(data.recommended);
  }
}

export function createDepositStages(percentage = CONFIG.DEFAULT_DEPOSIT_PERCENT) {
  const depositPercent = Math.min(100, Math.max(0, Number(percentage) || 0));
  if (depositPercent === 100) {
    return [{ name: "Full payment", percentage: 100, due: "Before work begins" }];
  }
  return [
    { name: "Deposit", percentage: depositPercent, due: "Before work begins" },
    { name: "Final payment", percentage: 100 - depositPercent, due: "Upon completion" }
  ];
}

/** Returns a local date string suitable for date inputs. */
export function dateAfterDays(dateValue, days) {
  const parsedDate = dateValue ? new Date(`${dateValue}T12:00:00`) : new Date();
  const date = Number.isNaN(parsedDate.getTime()) ? new Date() : parsedDate;
  date.setDate(date.getDate() + days);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}

/** Editable quote state shared by generators, storage, and views. */
export class Quotation {
  constructor(data = {}) {
    const taxPolicyId = data.taxPolicyId ||
      (data.vatEnabled ? CONFIG.TAX_POLICY_IDS.vat : CONFIG.TAX_POLICY_IDS.none);
    Object.assign(this, DEFAULT_QUOTE, data, { taxPolicyId });
    this.normalize(data);
  }

  normalize(data) {
    this.normalizeItems(data);
    this.normalizeRecurringCosts(data);
    this.normalizePaymentPlan(data);
    this.normalizePackages(data);
    this.acceptanceEnabled = data.acceptanceEnabled !== false;
    this.normalizeDates(data);
    this.normalizeLists(data);
    this.normalizeQuoteNumber();
    this.normalizeStatus();
    this.vatEnabled = this.taxPolicyId !== CONFIG.TAX_POLICY_IDS.none;
  }

  normalizeItems(data) {
    this.items = [];
    this.legacyRecurringCosts = [];
    (data.items || []).forEach((item) => {
      if (item.type === CONFIG.ITEM_TYPES.recurring) {
        this.legacyRecurringCosts.push(this.convertLegacyRecurringCost(item));
      } else {
        this.items.push(new LineItem({ ...item, type: CONFIG.ITEM_TYPES.oneTime }));
      }
    });
  }

  convertLegacyRecurringCost(item) {
    const text = `${item.item || ""} ${item.desc || ""}`.toLowerCase();
    const frequency = CONFIG.RECURRING_FREQUENCIES.find((value) =>
      text.includes(value.toLowerCase().replace("annually", "annual")));
    return new RecurringCost({
      description: [item.item, item.desc].filter(Boolean).join(" — "),
      amount: Math.max(0, Number(item.qty) || 0) * Math.max(0, Number(item.price) || 0),
      frequency: frequency || "Custom",
      customFrequency: frequency ? "" : "As stated in the original line item"
    });
  }

  normalizeRecurringCosts(data) {
    const costs = Array.isArray(data.recurringCosts) ? data.recurringCosts : [];
    this.recurringCosts = [
      ...this.legacyRecurringCosts,
      ...costs.map((cost) => new RecurringCost(cost))
    ];
    this.recurringCostsEnabled = data.recurringCostsEnabled === undefined
      ? this.recurringCosts.length > 0
      : Boolean(data.recurringCostsEnabled);
    delete this.legacyRecurringCosts;
  }

  normalizePaymentPlan(data) {
    const presets = CONFIG.PAYMENT_PRESETS;
    const requestedArrangement = data.paymentArrangement;
    const arrangement = Object.values(CONFIG.PAYMENT_ARRANGEMENTS).includes(requestedArrangement)
      ? requestedArrangement
      : (Number(data.depositPercent ?? CONFIG.DEFAULT_DEPOSIT_PERCENT) === CONFIG.DEFAULT_DEPOSIT_PERCENT
        ? CONFIG.PAYMENT_ARRANGEMENTS.depositBalance
        : CONFIG.PAYMENT_ARRANGEMENTS.custom);
    const sourceStages = Array.isArray(data.paymentStages) && data.paymentStages.length
      ? data.paymentStages
      : presets[arrangement] || createDepositStages(data.depositPercent ?? CONFIG.DEFAULT_DEPOSIT_PERCENT);
    this.paymentArrangement = arrangement;
    this.paymentStages = sourceStages.map((stage) => new PaymentStage(stage));
    this.depositPercent = this.paymentStages[0]?.percentage ?? CONFIG.DEFAULT_DEPOSIT_PERCENT;
  }

  normalizePackages(data) {
    const packages = data.packages || {};
    const options = Array.isArray(packages.options)
      ? packages.options.slice(0, CONFIG.MAX_PACKAGES).map((option) => new ServicePackage(option))
      : [];
    const recommendedId = options.find((option) => option.recommended)?.id;
    this.packages = {
      enabled: Boolean(packages.enabled),
      options: options.map((option) => ({
        ...option,
        recommended: option.id === recommendedId
      })),
      selectedPackageId: options.some((option) => option.id === packages.selectedPackageId)
        ? packages.selectedPackageId
        : null
    };
  }

  normalizeDates(data) {
    this.quoteDate = isValidDateInput(data.quoteDate)
      ? data.quoteDate
      : dateAfterDays("", 0);
    this.validityDays = Math.min(
      CONFIG.MAX_VALIDITY_DAYS,
      Math.max(1, Number(this.validityDays) || CONFIG.DEFAULT_VALIDITY_DAYS)
    );
    this.validUntil = isValidDateInput(data.validUntil)
      ? data.validUntil
      : dateAfterDays(this.quoteDate, this.validityDays);
    this.balanceDueDate = isValidDateInput(data.balanceDueDate) ? data.balanceDueDate : "";
  }

  normalizeLists(data) {
    this.exclusions = Array.isArray(data.exclusions) ? [...data.exclusions] : [];
    this.assumptions = Array.isArray(data.assumptions) ? [...data.assumptions] : [];
  }

  normalizeQuoteNumber() {
    this.quoteNumber = Math.max(
      CONFIG.FIRST_QUOTE_NUMBER,
      Number(this.quoteNumber) || CONFIG.FIRST_QUOTE_NUMBER
    );
  }

  normalizeStatus() {
    this.status = Object.values(CONFIG.QUOTE_STATUSES).includes(this.status)
      ? this.status
      : CONFIG.QUOTE_STATUSES.draft;
  }
}
