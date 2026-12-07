import { CONFIG } from "../config.js";

/** Calculates totals using registered tax strategies. */
export class PriceCalculator {
  constructor(taxPolicies) {
    this.taxPolicies = taxPolicies;
  }

  calculate(quote) {
    const included = quote.items.filter((item) => item.included);
    const oneTimeSubtotal = this.sumByType(included, CONFIG.ITEM_TYPES.oneTime);
    const recurringSubtotal = this.sumByType(included, CONFIG.ITEM_TYPES.recurring);
    const subtotal = oneTimeSubtotal + recurringSubtotal;
    const fallback = this.taxPolicies.get(CONFIG.TAX_POLICY_IDS.none);
    const policy = this.taxPolicies.get(quote.taxPolicyId) || fallback;
    const tax = policy.calculate(subtotal);
    const total = subtotal + tax;
    const withholding = quote.withholdingEnabled ? subtotal * CONFIG.WHT_RATE : 0;
    const deposit = total * quote.depositPercent / 100;
    return {
      oneTimeSubtotal,
      recurringSubtotal,
      subtotal,
      tax,
      total,
      withholding,
      netPayable: total - withholding,
      depositPercent: quote.depositPercent,
      deposit,
      balance: total - deposit,
      taxLabel: policy.label,
      taxEnabled: policy.enabled
    };
  }

  sumByType(items, type) {
    return items.reduce((sum, item) =>
      item.type === type ? sum + item.qty * item.price : sum, 0);
  }
}
