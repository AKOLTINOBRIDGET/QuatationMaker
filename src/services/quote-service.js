import { CONFIG } from "../config.js";
import { createDepositStages, dateAfterDays, Quotation } from "../domain/quotation.js";
import { validatePaymentStages } from "../domain/payment-plan.js";

/** Facade for quote generation, persistence, and history lookup. */
export class QuoteService {
  constructor({ repository, store, generatorFactory, calculator }) {
    Object.assign(this, { repository, store, generatorFactory, calculator });
  }

  async generateQuote(request) {
    const generated = await this.generatorFactory().generate(request);
    const current = this.store.getState();
    const quote = new Quotation({
      ...current,
      ...request,
      items: generated.items,
      recurringCosts: generated.recurringCosts,
      recurringCostsEnabled: generated.recurringCosts.length > 0,
      notes: generated.notes,
      exclusions: generated.exclusions,
      assumptions: generated.assumptions,
      timeline: generated.timeline,
      paymentTerms: generated.paymentTerms,
      validityDays: generated.validityDays,
      depositPercent: generated.depositPercent,
      paymentArrangement: generated.depositPercent === 50
        ? "deposit-balance"
        : "custom",
      paymentStages: createDepositStages(generated.depositPercent),
      validUntil: dateAfterDays(current.quoteDate, generated.validityDays)
    });
    this.store.dispatch(quote);
    return quote;
  }

  async refineQuote(instruction) {
    const request = this.validateRefinementInstruction(instruction);
    const current = this.store.getState();
    const revised = await this.generatorFactory().refine({ instruction: request, quote: current });
    const quote = new Quotation({
      ...current,
      items: this.preserveItemInclusion(revised.items, current.items),
      recurringCosts: revised.recurringCosts,
      recurringCostsEnabled: revised.recurringCosts.length > 0,
      notes: revised.notes || current.notes
    });
    this.store.dispatch(quote);
    return quote;
  }

  validateRefinementInstruction(instruction) {
    const request = typeof instruction === "string" ? instruction.trim() : "";
    if (!request) throw new Error("Describe the change you want Gemini to make.");
    if (request.length > CONFIG.MAX_REFINEMENT_INSTRUCTION_CHARS) {
      throw new Error(`Keep the instruction under ${CONFIG.MAX_REFINEMENT_INSTRUCTION_CHARS} characters.`);
    }
    return request;
  }

  preserveItemInclusion(revisedItems, currentItems) {
    const inclusionByName = new Map(currentItems.map((item) => [
      item.item.trim().toLowerCase(),
      item.included
    ]));
    return revisedItems.map((item) => ({
      ...item,
      included: inclusionByName.get(item.item.trim().toLowerCase()) ?? true
    }));
  }

  saveQuote() {
    const quote = this.store.getState();
    this.validateQuote(quote);
    const total = this.calculator.calculate(quote).total;
    const saved = this.repository.save({ ...quote, total });
    this.store.dispatch(saved);
    return saved;
  }

  validateQuote(quote) {
    validatePaymentStages(quote.paymentStages);
    if (quote.recurringCostsEnabled) this.validateRecurringCosts(quote.recurringCosts);
    if (quote.packages.enabled) this.validatePackages(quote.packages.options);
  }

  validateRecurringCosts(costs) {
    if (!costs.length) throw new Error("Add a recurring cost or turn off the recurring section.");
    costs.forEach((cost, index) => {
      if (!cost.description.trim()) {
        throw new Error(`Enter a description for recurring cost ${index + 1}.`);
      }
      if (cost.frequency === "Custom" && !cost.customFrequency.trim()) {
        throw new Error(`Specify the billing frequency for recurring cost ${index + 1}.`);
      }
    });
  }

  validatePackages(options) {
    if (!options.length) throw new Error("Add a package or turn off package options.");
    options.forEach((option, index) => {
      if (!option.name.trim()) throw new Error(`Enter a name for package ${index + 1}.`);
      if (!Number.isFinite(option.price) || option.price < 0) {
        throw new Error(`Enter a valid price for package ${index + 1}.`);
      }
    });
  }

  loadRecent() {
    return this.repository.getAll().map((record) => {
      const quote = new Quotation(record);
      return { ...quote, total: this.calculator.calculate(quote).total };
    });
  }

  loadQuote(id) {
    const record = this.repository.getById(id);
    return record ? new Quotation(record) : null;
  }

  deleteQuote(id) {
    return this.repository.delete(id);
  }
}
