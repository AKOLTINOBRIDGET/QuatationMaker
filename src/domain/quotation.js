import { CONFIG } from "../config.js";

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
  notes: CONFIG.DEFAULT_NOTES,
  validityDays: CONFIG.DEFAULT_VALIDITY_DAYS,
  depositPercent: 50,
  paymentTerms: CONFIG.DEFAULT_PAYMENT_TERMS,
  balanceDueDate: "",
  timeline: "",
  exclusions: [],
  assumptions: [],
  termsAndConditions: CONFIG.DEFAULT_TERMS,
  withholdingEnabled: false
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
    this.items = (data.items || []).map((item) => new LineItem(item));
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
    this.depositPercent = Math.min(100, Math.max(0, Number(this.depositPercent) || 0));
    this.balanceDueDate = isValidDateInput(data.balanceDueDate) ? data.balanceDueDate : "";
    this.exclusions = Array.isArray(data.exclusions) ? [...data.exclusions] : [];
    this.assumptions = Array.isArray(data.assumptions) ? [...data.assumptions] : [];
    this.quoteNumber = Math.max(
      CONFIG.FIRST_QUOTE_NUMBER,
      Number(this.quoteNumber) || CONFIG.FIRST_QUOTE_NUMBER
    );
    this.vatEnabled = this.taxPolicyId !== CONFIG.TAX_POLICY_IDS.none;
  }
}
