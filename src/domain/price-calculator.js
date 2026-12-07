import { CONFIG } from "../config.js";

/** Calculates totals using registered tax strategies. */
export class PriceCalculator {
  constructor(taxPolicies) {
    this.taxPolicies = taxPolicies;
  }

  calculate(quote) {
    const included = quote.items.filter((item) => item.included);
    const subtotal = included.reduce((sum, item) => sum + item.qty * item.price, 0);
    const fallback = this.taxPolicies.get(CONFIG.TAX_POLICY_IDS.none);
    const policy = this.taxPolicies.get(quote.taxPolicyId) || fallback;
    const tax = policy.calculate(subtotal);
    const total = subtotal + tax;
    const withholding = quote.withholdingEnabled ? subtotal * CONFIG.WHT_RATE : 0;
    const paymentPercent = quote.paymentStages[0]?.percentage ?? quote.depositPercent;
    const deposit = Math.round(total * paymentPercent / 100);
    const roundedTotal = Math.round(total);
    return {
      subtotal,
      tax,
      total,
      withholding,
      netPayable: total - withholding,
      paymentPercent,
      deposit,
      balance: roundedTotal - deposit,
      paymentStages: this.calculatePaymentStages(total, quote.paymentStages),
      taxLabel: policy.label,
      taxEnabled: policy.enabled
    };
  }

  calculatePaymentStages(total, stages) {
    return stages.map((stage) => ({
      ...stage,
      amount: Math.round(total * stage.percentage / 100)
    }));
  }
}
