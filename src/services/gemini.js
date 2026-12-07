import { CONFIG, DEMO_QUOTE, RESPONSE_SCHEMA } from "../config.js";
import { LineItem, Quotation } from "../domain/quotation.js";

/** A generator must resolve to a quotation or reject with an actionable error. */
export class QuoteGenerator {
  async generate() {
    throw new Error("QuoteGenerator.generate must be implemented.");
  }
}

export class QuoteGenerationError extends Error {
  constructor(type, detail = "") {
    super(detail ? `${CONFIG.ERRORS[type]}: ${detail}` : CONFIG.ERRORS[type]);
    this.type = type;
  }
}

/** Adapts the Gemini envelope and JSON text into validated domain data. */
export class GeminiResponseAdapter {
  adapt(payload) {
    const text = payload?.candidates?.[0]?.content?.parts?.map((part) => part.text || "").join("");
    if (!text) throw new QuoteGenerationError("response");
    return this.parseQuotation(text);
  }

  parseQuotation(text) {
    const cleaned = text.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
    let parsed;
    try {
      parsed = JSON.parse(cleaned);
    } catch {
      throw new QuoteGenerationError("response", "Could not parse JSON.");
    }
    return this.validateQuotation(parsed);
  }

  validateQuotation(data) {
    if (!data || !Array.isArray(data.items) ||
        data.items.length < CONFIG.MIN_ITEMS || data.items.length > CONFIG.MAX_ITEMS ||
        typeof data.notes !== "string") {
      throw new QuoteGenerationError("response");
    }
    const items = data.items.map((item) => this.validateItem(item));
    return new Quotation({ items, notes: data.notes.slice(0, CONFIG.MAX_NOTES_CHARS) });
  }

  validateItem(item) {
    const qty = Number(item?.qty);
    const price = Number(item?.price);
    if (typeof item?.item !== "string" || typeof item?.desc !== "string" ||
        !item.item.trim() || !item.desc.trim() ||
        !Number.isFinite(qty) || !Number.isFinite(price)) {
      throw new QuoteGenerationError("response", "An item is missing valid fields.");
    }
    return new LineItem({
      item: item.item.slice(0, CONFIG.MAX_ITEM_NAME_CHARS),
      desc: item.desc.slice(0, CONFIG.MAX_DESCRIPTION_CHARS),
      qty: Math.max(CONFIG.MIN_NUMBER, qty),
      price: Math.max(CONFIG.MIN_NUMBER, Math.round(price))
    });
  }
}

/** Calls Gemini with a session key, structured output, and a bounded timeout. */
export class GeminiQuoteGenerator extends QuoteGenerator {
  constructor({ keyStore, responseAdapter, fetchImpl }) {
    super();
    Object.assign(this, { keyStore, responseAdapter, fetchImpl });
  }

  async generate(request) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), CONFIG.TIMEOUT_MS);
    try {
      return await this.requestQuote(request, controller.signal);
    } catch (error) {
      throw this.classifyError(error);
    } finally {
      clearTimeout(timeout);
    }
  }

  async requestQuote(request, signal) {
    const response = await this.fetchImpl(`${CONFIG.ENDPOINT}${CONFIG.MODEL}:generateContent`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": this.keyStore.get() },
      body: JSON.stringify(this.createPayload(request)),
      signal
    });
    if (!response.ok) throw this.httpError(response.status);
    let payload;
    try {
      payload = await response.json();
    } catch {
      throw new QuoteGenerationError("response", "The API response was not JSON.");
    }
    return this.responseAdapter.adapt(payload);
  }

  createPayload(request) {
    return {
      contents: [{ parts: [{ text: this.createPrompt(request) }] }],
      generationConfig: { responseMimeType: "application/json", responseSchema: RESPONSE_SCHEMA }
    };
  }

  createPrompt(request) {
    return `You are an expert quotation assistant for Ugandan freelancers. User is a ${request.profession}. Job: ${request.description}. Generate ${CONFIG.MIN_ITEMS}-${CONFIG.MAX_ITEMS} professional line items with realistic UGX prices. Return JSON only.`;
  }

  httpError(status) {
    if (status === CONFIG.HTTP_STATUS.notFound) return new QuoteGenerationError("model");
    if (status === CONFIG.HTTP_STATUS.tooManyRequests) return new QuoteGenerationError("rate");
    if (status === CONFIG.HTTP_STATUS.unauthorized || status === CONFIG.HTTP_STATUS.forbidden) {
      return new QuoteGenerationError("key");
    }
    return new QuoteGenerationError("network", `HTTP ${status}`);
  }

  classifyError(error) {
    if (error instanceof QuoteGenerationError) return error;
    if (error.name === "AbortError") return new QuoteGenerationError("timeout");
    return new QuoteGenerationError("network", "Check your internet connection.");
  }
}

/** Offline fallback that supplies the built-in walkthrough quotation. */
export class DemoQuoteGenerator extends QuoteGenerator {
  async generate() {
    return new Quotation(DEMO_QUOTE);
  }
}

/** Selects a registered generator without coupling the service to its implementation. */
export function createQuoteGenerator(registry, keyStore) {
  return (keyStore.has() ? registry.gemini : registry.demo)();
}
