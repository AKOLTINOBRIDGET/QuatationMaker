import { dateAfterDays, Quotation } from "../domain/quotation.js";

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
      notes: generated.notes,
      exclusions: generated.exclusions,
      assumptions: generated.assumptions,
      timeline: generated.timeline,
      paymentTerms: generated.paymentTerms,
      validityDays: generated.validityDays,
      depositPercent: generated.depositPercent,
      validUntil: dateAfterDays(current.quoteDate, generated.validityDays)
    });
    this.store.dispatch(quote);
    return quote;
  }

  saveQuote() {
    const quote = this.store.getState();
    const total = this.calculator.calculate(quote).total;
    const saved = this.repository.save({ ...quote, total });
    this.store.dispatch(saved);
    return saved;
  }

  loadRecent() {
    return this.repository.getAll();
  }

  loadQuote(id) {
    return this.repository.getById(id);
  }

  deleteQuote(id) {
    return this.repository.delete(id);
  }
}
