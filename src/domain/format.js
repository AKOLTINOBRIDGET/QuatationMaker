import { CONFIG } from "../config.js";

const currencyFormat = new Intl.NumberFormat("en-UG", {
  style: "currency",
  currency: "UGX",
  maximumFractionDigits: 0
});

/** Formats an amount as Ugandan Shillings. */
export function formatMoney(amount) {
  return currencyFormat.format(Math.round(Number(amount) || 0));
}

/** Builds the sequential identifier displayed on quotations. */
export function quoteNumberLabel(number) {
  return `${CONFIG.QUOTE_PREFIX}-${String(number).padStart(CONFIG.QUOTE_NUMBER_WIDTH, "0")}`;
}

/** Creates a local ID, including on browsers without secure-context UUID support. */
export function createId() {
  return globalThis.crypto?.randomUUID?.() ||
    `quote-${Date.now()}-${Math.random().toString(36).slice(2, 2 + CONFIG.ID_SUFFIX_LENGTH)}`;
}
