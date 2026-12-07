import { CONFIG } from "../config.js";

/** A quotation line with normalized quantities and inclusion state. */
export class LineItem {
  constructor(data = {}) {
    this.item = String(data.item || "");
    this.desc = String(data.desc || "");
    this.qty = Math.max(CONFIG.MIN_NUMBER, Number(data.qty) || CONFIG.MIN_NUMBER);
    this.price = Math.max(CONFIG.MIN_NUMBER, Number(data.price) || CONFIG.MIN_NUMBER);
    this.included = data.included !== false;
  }
}

/** Editable quote state shared by generators, storage, and views. */
export class Quotation {
  constructor(data = {}) {
    const taxPolicyId = data.taxPolicyId ||
      (data.vatEnabled ? CONFIG.TAX_POLICY_IDS.vat : CONFIG.TAX_POLICY_IDS.none);
    Object.assign(this, {
      businessName: "",
      clientName: "",
      description: "",
      profession: CONFIG.PROFESSIONS[0],
      quoteNumber: CONFIG.FIRST_QUOTE_NUMBER,
      notes: CONFIG.DEFAULT_NOTES,
      ...data,
      taxPolicyId
    });
    this.items = (data.items || []).map((item) => new LineItem(item));
    this.quoteNumber = Math.max(
      CONFIG.FIRST_QUOTE_NUMBER,
      Number(this.quoteNumber) || CONFIG.FIRST_QUOTE_NUMBER
    );
    this.vatEnabled = this.taxPolicyId !== CONFIG.TAX_POLICY_IDS.none;
  }
}
