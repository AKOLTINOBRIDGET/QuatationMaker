import { CONFIG } from "../config.js";

/** Default zero-tax strategy; calculators can accept other policies unchanged. */
export class TaxPolicy {
  constructor() {
    this.id = CONFIG.TAX_POLICY_IDS.none;
    this.label = "Tax";
    this.enabled = false;
  }

  calculate() {
    return 0;
  }
}

/** Ugandan VAT strategy used by the quotation editor's VAT toggle. */
export class VatTaxPolicy extends TaxPolicy {
  constructor() {
    super();
    this.id = CONFIG.TAX_POLICY_IDS.vat;
    this.label = `VAT (${CONFIG.VAT_RATE * 100}%)`;
    this.enabled = true;
  }

  calculate(subtotal) {
    return subtotal * CONFIG.VAT_RATE;
  }
}
