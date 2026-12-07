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
      businessPhone: byId("business-phone"),
      businessEmail: byId("business-email"),
      businessTin: byId("business-tin"),
      client: byId("client-name"),
      clientPhone: byId("client-phone"),
      clientEmail: byId("client-email"),
      description: byId("job-description"),
      profession: byId("profession"),
      vat: byId("vat-toggle"),
      withholding: byId("withholding-toggle"),
      validUntil: byId("valid-until"),
      balanceDueDate: byId("balance-due-date"),
      depositPercent: byId("deposit-percent"),
      paymentTerms: byId("payment-terms"),
      timeline: byId("timeline"),
      exclusions: byId("exclusions"),
      assumptions: byId("assumptions"),
      termsAndConditions: byId("terms-and-conditions")
    });
    this.fields = [
      this.business, this.businessPhone, this.businessEmail, this.businessTin,
      this.client, this.clientPhone, this.clientEmail, this.description,
      this.validUntil, this.balanceDueDate, this.depositPercent, this.paymentTerms, this.timeline,
      this.exclusions, this.assumptions, this.termsAndConditions
    ];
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
      businessPhone: this.businessPhone.value.trim(),
      businessEmail: this.businessEmail.value.trim(),
      businessTin: this.businessTin.value.trim(),
      clientName: this.client.value.trim(),
      clientPhone: this.clientPhone.value.trim(),
      clientEmail: this.clientEmail.value.trim(),
      description: this.description.value.trim(),
      profession: this.profession.value,
      validUntil: this.validUntil.value,
      balanceDueDate: this.balanceDueDate.value,
      depositPercent: Math.min(100, Math.max(0, Number(this.depositPercent.value) || 0)),
      paymentTerms: this.paymentTerms.value.trim(),
      timeline: this.timeline.value.trim(),
      exclusions: this.readList(this.exclusions),
      assumptions: this.readList(this.assumptions),
      termsAndConditions: this.termsAndConditions.value.trim(),
      withholdingEnabled: this.withholding.checked
    };
  }

  readList(field) {
    return field.value.split(/\r?\n/).map((value) => value.trim()).filter(Boolean);
  }

  populate(quote) {
    this.business.value = quote.businessName;
    this.businessPhone.value = quote.businessPhone;
    this.businessEmail.value = quote.businessEmail;
    this.businessTin.value = quote.businessTin;
    this.client.value = quote.clientName;
    this.clientPhone.value = quote.clientPhone;
    this.clientEmail.value = quote.clientEmail;
    this.description.value = quote.description;
    this.profession.value = quote.profession;
    this.vat.checked = quote.taxPolicyId !== CONFIG.TAX_POLICY_IDS.none;
    this.withholding.checked = quote.withholdingEnabled;
    this.validUntil.value = quote.validUntil;
    this.balanceDueDate.value = quote.balanceDueDate;
    this.depositPercent.value = String(quote.depositPercent);
    this.paymentTerms.value = quote.paymentTerms;
    this.timeline.value = quote.timeline;
    this.exclusions.value = quote.exclusions.join("\n");
    this.assumptions.value = quote.assumptions.join("\n");
    this.termsAndConditions.value = quote.termsAndConditions;
    this.renderProfessionConsiderations();
  }

  renderProfessionConsiderations() {
    const list = byId("profession-checklist");
    const suggestions = CONFIG.PROFESSION_CONSIDERATIONS[this.profession.value] ||
      CONFIG.PROFESSION_CONSIDERATIONS.Other;
    list.replaceChildren(...suggestions.map((suggestion) => {
      const item = document.createElement("li");
      item.textContent = suggestion;
      return item;
    }));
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
    fields.append(this.createTypeSelect(item.type, index));
    return fields;
  }

  createTypeSelect(value, index) {
    const select = document.createElement("select");
    select.setAttribute("aria-label", "Cost frequency");
    select.dataset.index = index;
    select.dataset.field = "type";
    [
      [CONFIG.ITEM_TYPES.oneTime, "One-time"],
      [CONFIG.ITEM_TYPES.recurring, "Recurring"]
    ].forEach(([type, label]) => {
      const option = document.createElement("option");
      option.value = type;
      option.textContent = label;
      select.append(option);
    });
    select.value = value;
    return select;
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
    this.renderHeader(quote);
    this.renderTotals(totals);
    this.renderItems(quote.items);
    this.renderTerms(quote);
  }

  renderHeader(quote) {
    const businessContact = byId("preview-business-contact");
    const clientContact = byId("preview-client-contact");
    byId("preview-business").textContent = quote.businessName || "Your Business Name";
    businessContact.textContent = this.joinContact([
      quote.businessPhone, quote.businessEmail, quote.businessTin && `TIN ${quote.businessTin}`
    ]);
    businessContact.hidden = !businessContact.textContent;
    byId("preview-client").textContent = quote.clientName || "Client name";
    clientContact.textContent = this.joinContact([quote.clientPhone, quote.clientEmail]);
    clientContact.hidden = !clientContact.textContent;
    byId("preview-number").textContent = quoteNumberLabel(quote.quoteNumber);
    byId("preview-date").textContent = this.formatDate(quote.quoteDate);
    byId("preview-valid-until").textContent = this.formatDate(quote.validUntil);
    const balanceDate = byId("preview-balance-date");
    balanceDate.textContent = quote.balanceDueDate
      ? `Balance due by ${this.formatDate(quote.balanceDueDate)}`
      : "";
    balanceDate.hidden = !quote.balanceDueDate;
    byId("preview-timeline").textContent = quote.timeline || "To be agreed";
  }

  renderTerms(quote) {
    byId("preview-notes").textContent = quote.notes || CONFIG.DEFAULT_NOTES;
    byId("preview-payment-terms").textContent = quote.paymentTerms || "To be agreed";
    byId("preview-terms").textContent = quote.termsAndConditions || "To be agreed";
    this.renderList("preview-exclusions", quote.exclusions);
    this.renderList("preview-assumptions", quote.assumptions);
    byId("wht-disclaimer").hidden = !quote.withholdingEnabled;
  }

  renderTotals(totals) {
    byId("preview-one-time").textContent = formatMoney(totals.oneTimeSubtotal);
    byId("preview-recurring").textContent = formatMoney(totals.recurringSubtotal);
    byId("preview-subtotal").textContent = formatMoney(totals.subtotal);
    byId("preview-vat").textContent = formatMoney(totals.tax);
    byId("preview-total").textContent = formatMoney(totals.total);
    byId("preview-withholding").textContent = `− ${formatMoney(totals.withholding)}`;
    byId("preview-net-payable").textContent = formatMoney(totals.netPayable);
    byId("preview-deposit").textContent = formatMoney(totals.deposit);
    byId("preview-balance").textContent = formatMoney(totals.balance);
    byId("preview-deposit-label").textContent = `Deposit (${totals.depositPercent}%)`;
    byId("vat-row").firstElementChild.textContent = totals.taxLabel;
    byId("vat-row").hidden = !totals.taxEnabled;
    byId("withholding-row").hidden = !totals.withholding;
    byId("net-payable-row").hidden = !totals.withholding;
  }

  renderItems(items) {
    const tbody = byId("preview-items");
    const included = items.filter((item) => item.included);
    tbody.replaceChildren();
    [CONFIG.ITEM_TYPES.oneTime, CONFIG.ITEM_TYPES.recurring].forEach((type) => {
      const group = included.filter((item) => item.type === type);
      if (!group.length) return;
      tbody.append(this.createGroupHeading(type));
      group.forEach((item) => tbody.append(this.createRow(item)));
    });
    if (!tbody.children.length) this.renderEmptyRow(tbody);
  }

  createGroupHeading(type) {
    const row = document.createElement("tr");
    row.className = "item-group-heading";
    const cell = this.cell("", type === CONFIG.ITEM_TYPES.recurring
      ? "Recurring costs (per stated period)"
      : "One-time costs");
    cell.colSpan = 5;
    row.append(cell);
    return row;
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

  joinContact(values) {
    return values.filter(Boolean).join(" · ");
  }

  formatDate(value) {
    if (!value) return "—";
    const date = new Date(`${value}T12:00:00`);
    return new Intl.DateTimeFormat("en-UG", {
      year: "numeric", month: "long", day: "numeric"
    }).format(date);
  }

  renderList(id, values) {
    const list = byId(id);
    list.replaceChildren(...values.map((value) => {
      const item = document.createElement("li");
      item.textContent = value;
      return item;
    }));
    list.closest(".paper-terms").hidden = values.length === 0;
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
