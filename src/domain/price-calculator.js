import { CONFIG } from "../config.js";

/** Calculates totals using registered tax strategies. */
export class PriceCalculator {
  constructor(taxPolicies) {
    this.taxPolicies = taxPolicies;
  }

  calculate(quote) {
    const subtotal = quote.items.reduce((sum, item) =>
      item.included ? sum + item.qty * item.price : sum, 0);
    const fallback = this.taxPolicies.get(CONFIG.TAX_POLICY_IDS.none);
    const policy = this.taxPolicies.get(quote.taxPolicyId) || fallback;
    const tax = policy.calculate(subtotal);
    return {
      subtotal,
      tax,
      total: subtotal + tax,
      taxLabel: policy.label,
      taxEnabled: policy.enabled
    };
  }
}
