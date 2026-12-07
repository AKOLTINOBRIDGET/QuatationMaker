import { Quotation } from "../domain/quotation.js";

/** Publishes immutable quote replacements to subscribed views. */
export class Store {
  constructor(initialQuote) {
    this.quote = new Quotation(initialQuote);
    this.listeners = new Set();
  }

  getState() {
    return this.quote;
  }

  subscribe(listener) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  dispatch(quote, options = {}) {
    this.quote = new Quotation(quote);
    this.listeners.forEach((listener) => listener(this.quote, options));
  }
}
