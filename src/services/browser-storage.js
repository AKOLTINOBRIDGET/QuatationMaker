import { CONFIG } from "../config.js";
import { createId } from "../domain/format.js";

/** Keeps Gemini credentials for one browser session and migrates older demo keys once. */
export class KeyStore {
  constructor(sessionStorage, legacyStorage) {
    this.storage = sessionStorage;
    const oldKey = legacyStorage.getItem(CONFIG.STORAGE_KEYS.apiKey);
    if (oldKey && !this.get()) this.set(oldKey);
    legacyStorage.removeItem(CONFIG.STORAGE_KEYS.apiKey);
  }

  get() {
    return this.storage.getItem(CONFIG.STORAGE_KEYS.apiKey) || "";
  }

  has() {
    return Boolean(this.get());
  }

  set(key) {
    this.storage.setItem(CONFIG.STORAGE_KEYS.apiKey, key);
  }

  clear() {
    this.storage.removeItem(CONFIG.STORAGE_KEYS.apiKey);
  }
}

/** Persists quotations behind a small save/load/delete interface. */
export class QuoteRepository {
  constructor(storage) {
    this.storage = storage;
  }

  getAll() {
    const value = this.storage.getItem(CONFIG.STORAGE_KEYS.quotations);
    const records = value ? JSON.parse(value) : [];
    if (!Array.isArray(records)) throw new Error("Saved quotations are not valid.");
    return records.map((record) => ({
      ...record,
      items: (record.items || []).map((item) => ({ ...item }))
    }));
  }

  getById(id) {
    return this.getAll().find((quote) => quote.id === id) || null;
  }

  save(quote) {
    const records = this.getAll();
    const saved = { ...quote, id: quote.id || createId(), savedAt: new Date().toISOString() };
    const index = records.findIndex((record) => record.id === saved.id);
    if (index < 0) records.unshift(saved);
    else records[index] = saved;
    this.storage.setItem(CONFIG.STORAGE_KEYS.quotations, JSON.stringify(records));
    return saved;
  }

  updateStatus(id, status) {
    if (!Object.values(CONFIG.QUOTE_STATUSES).includes(status)) {
      throw new Error("Quotation status is not valid.");
    }
    const records = this.getAll();
    const quote = records.find((record) => record.id === id);
    if (!quote) throw new Error("Saved quotation not found.");
    quote.status = status;
    this.storage.setItem(CONFIG.STORAGE_KEYS.quotations, JSON.stringify(records));
    return quote;
  }

  delete(id) {
    const records = this.getAll();
    const remaining = records.filter((quote) => quote.id !== id);
    this.storage.setItem(CONFIG.STORAGE_KEYS.quotations, JSON.stringify(remaining));
    return remaining.length !== records.length;
  }
}
