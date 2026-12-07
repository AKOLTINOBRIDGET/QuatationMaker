import { CONFIG } from "../config.js";
import { formatMoney, quoteNumberLabel } from "../domain/format.js";
import { byId } from "./dom.js";

/** Displays status and error feedback without inserting HTML strings. */
export class Toast {
  constructor(element) {
    this.element = element;
  }

  show(message, type = "") {
    this.element.textContent = message;
    this.element.className = `status-message${type ? ` ${type}` : ""}`;
  }
}

/** Owns the form fields and converts them to and from quote values. */
export class FormView {
  constructor() {
    Object.assign(this, {
      business: byId("business-name"),
      client: byId("client-name"),
      description: byId("job-description"),
      profession: byId("profession"),
      vat: byId("vat-toggle")
    });
  }

  initializeProfessions() {
    this.profession.replaceChildren(...CONFIG.PROFESSIONS.map((profession) => {
      const option = document.createElement("option");
      option.value = profession;
      option.textContent = profession;
      return option;
    }));
  }

  readRequest() {
    return {
      businessName: this.business.value.trim(),
      clientName: this.client.value.trim(),
      description: this.description.value.trim(),
      profession: this.profession.value
    };
  }

  populate(quote) {
    this.business.value = quote.businessName;
    this.client.value = quote.clientName;
    this.description.value = quote.description;
    this.profession.value = quote.profession;
    this.vat.checked = quote.taxPolicyId !== CONFIG.TAX_POLICY_IDS.none;
  }
}

/** Renders editable items using DOM properties, not untrusted HTML. */
export class ItemsEditorView {
  constructor(root) {
    this.root = root;
  }

  render(quote) {
    this.root.replaceChildren();
    if (!quote.items.length) return this.renderEmpty();
    quote.items.forEach((item, index) => this.root.append(this.createRow(item, index)));
  }

  renderEmpty() {
    const empty = document.createElement("div");
    empty.className = "empty-items";
    empty.textContent = "No items yet. Add a custom item or generate a quotation.";
    this.root.append(empty);
  }

  createRow(item, index) {
    const row = document.createElement("div");
    row.className = "item-row";
    row.append(this.createCheckbox(item, index), this.createFields(item, index), this.createDelete(item, index));
    return row;
  }

  createCheckbox(item, index) {
    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.checked = item.included;
    checkbox.setAttribute("aria-label", `Include ${item.item || "quotation item"}`);
    checkbox.dataset.index = index;
    checkbox.dataset.field = "included";
    return checkbox;
  }

  createFields(item, index) {
    const fields = document.createElement("div");
    fields.className = "item-fields";
    const definitions = [
      ["item", "Item name", "text"],
      ["desc", "Description", "text"],
      ["qty", "Qty", "number"],
      ["price", "Price (UGX)", "number"]
    ];
    definitions.forEach(([field, label, type]) =>
      fields.append(this.createInput(field, label, type, item[field], index)));
    return fields;
  }

  createInput(field, label, type, value, index) {
    const input = document.createElement("input");
    Object.assign(input, { type, value, placeholder: label });
    input.setAttribute("aria-label", label);
    input.dataset.index = index;
    input.dataset.field = field;
    if (type === "number") {
      Object.assign(input, {
        min: String(CONFIG.MIN_NUMBER),
        step: field === "qty" ? CONFIG.QUANTITY_STEP : CONFIG.PRICE_STEP
      });
    }
    if (field === "item") input.className = "item-name";
    return input;
  }

  createDelete(item, index) {
    const button = document.createElement("button");
    Object.assign(button, { type: "button", className: "delete-button", textContent: "×" });
    button.dataset.deleteIndex = index;
    button.setAttribute("aria-label", `Delete ${item.item || "quotation item"}`);
    return button;
  }
}

/** Renders the A4 quotation and calculated totals. */
export class PreviewView {
  constructor(calculator) {
    this.calculator = calculator;
  }

  render(quote) {
    const totals = this.calculator.calculate(quote);
    byId("preview-business").textContent = quote.businessName || "Your Business Name";
    byId("preview-client").textContent = quote.clientName || "Client name";
    byId("preview-number").textContent = quoteNumberLabel(quote.quoteNumber);
    byId("preview-date").textContent = new Intl.DateTimeFormat("en-UG", {
      year: "numeric", month: "long", day: "numeric"
    }).format(new Date());
    this.renderTotals(totals);
    this.renderItems(quote.items);
    byId("preview-notes").textContent = quote.notes || CONFIG.DEFAULT_NOTES;
  }

  renderTotals(totals) {
    byId("preview-subtotal").textContent = formatMoney(totals.subtotal);
    byId("preview-vat").textContent = formatMoney(totals.tax);
    byId("preview-total").textContent = formatMoney(totals.total);
    byId("vat-row").firstElementChild.textContent = totals.taxLabel;
    byId("vat-row").hidden = !totals.taxEnabled;
  }

  renderItems(items) {
    const tbody = byId("preview-items");
    tbody.replaceChildren(...items.filter((item) => item.included).map((item) => this.createRow(item)));
    if (!tbody.children.length) this.renderEmptyRow(tbody);
  }

  createRow(item) {
    const row = document.createElement("tr");
    row.append(
      this.cell("col-item line-name", item.item || "Untitled item"),
      this.cell("col-desc", item.desc || "—"),
      this.cell("col-qty", String(item.qty)),
      this.cell("col-price", formatMoney(item.price)),
      this.cell("col-amount", formatMoney(item.qty * item.price))
    );
    return row;
  }

  cell(className, text) {
    const cell = document.createElement("td");
    cell.className = className;
    cell.textContent = text;
    return cell;
  }

  renderEmptyRow(tbody) {
    const row = document.createElement("tr");
    const cell = this.cell("", "Add or select an item to include it in this quotation.");
    cell.colSpan = 5;
    cell.style.textAlign = "center";
    row.append(cell);
    tbody.append(row);
  }
}

/** Displays saved quotations with load and delete actions. */
export class RecentListView {
  constructor(root) {
    this.root = root;
  }

  render(quotes) {
    this.root.replaceChildren();
    byId("recent-count").textContent = `${quotes.length} saved on this device`;
    if (!quotes.length) return this.renderEmpty();
    quotes.slice(0, CONFIG.MAX_RECENT).forEach((quote) => this.root.append(this.createRow(quote)));
  }

  renderEmpty() {
    const empty = document.createElement("p");
    empty.className = "recent-empty";
    empty.textContent = "Your saved quotations will appear here.";
    this.root.append(empty);
  }

  createRow(quote) {
    const row = document.createElement("div");
    row.className = "recent-item";
    const load = document.createElement("button");
    load.type = "button";
    load.className = "recent-load";
    load.dataset.quoteId = quote.id;
    load.textContent = `${quote.clientName || quote.businessName || "Untitled quotation"} · ${quoteNumberLabel(quote.quoteNumber)} · ${formatMoney(quote.total || 0)}`;
    const remove = document.createElement("button");
    Object.assign(remove, { type: "button", className: "recent-delete", textContent: "Delete" });
    remove.dataset.deleteQuoteId = quote.id;
    row.append(load, remove);
    return row;
  }
}
