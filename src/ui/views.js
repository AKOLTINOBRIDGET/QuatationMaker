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
      acceptance: byId("acceptance-toggle"),
      validUntil: byId("valid-until"),
      balanceDueDate: byId("balance-due-date"),
      paymentTerms: byId("payment-terms"),
      timeline: byId("timeline"),
      exclusions: byId("exclusions"),
      assumptions: byId("assumptions"),
      termsAndConditions: byId("terms-and-conditions")
    });
    this.fields = [
      this.business, this.businessPhone, this.businessEmail, this.businessTin,
      this.client, this.clientPhone, this.clientEmail, this.description,
      this.validUntil, this.balanceDueDate, this.paymentTerms, this.timeline,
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
      paymentTerms: this.paymentTerms.value.trim(),
      timeline: this.timeline.value.trim(),
      exclusions: this.readList(this.exclusions),
      assumptions: this.readList(this.assumptions),
      termsAndConditions: this.termsAndConditions.value.trim(),
      withholdingEnabled: this.withholding.checked,
      acceptanceEnabled: this.acceptance.checked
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
    this.acceptance.checked = quote.acceptanceEnabled;
    this.validUntil.value = quote.validUntil;
    this.balanceDueDate.value = quote.balanceDueDate;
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
    this.renderHeader(quote);
    this.renderTotals(totals);
    this.renderItems(quote.items);
    this.renderPackages(quote.packages);
    this.renderPaymentStages(totals.paymentStages);
    this.renderRecurringCosts(quote);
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
    byId("preview-description").textContent = quote.description || "No project description provided.";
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
    byId("preview-acceptance").hidden = !quote.acceptanceEnabled;
  }

  renderTotals(totals) {
    byId("preview-subtotal").textContent = formatMoney(totals.subtotal);
    byId("preview-vat").textContent = formatMoney(totals.tax);
    byId("preview-total").textContent = formatMoney(totals.total);
    byId("preview-withholding").textContent = `− ${formatMoney(totals.withholding)}`;
    byId("preview-net-payable").textContent = formatMoney(totals.netPayable);
    byId("vat-row").firstElementChild.textContent = totals.taxLabel;
    byId("vat-row").hidden = !totals.taxEnabled;
    byId("withholding-row").hidden = !totals.withholding;
    byId("net-payable-row").hidden = !totals.withholding;
  }

  renderItems(items) {
    const tbody = byId("preview-items");
    const included = items.filter((item) => item.included);
    tbody.replaceChildren();
    included.forEach((item) => tbody.append(this.createRow(item)));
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

  renderPaymentStages(stages) {
    const root = byId("preview-payment-stages");
    const percentage = stages.reduce((sum, stage) => sum + stage.percentage, 0);
    const total = byId("preview-payment-percent-total");
    total.textContent = `Payment percentages total ${percentage}%`;
    total.classList.toggle("invalid", Math.abs(percentage - 100) > 0.001);
    root.replaceChildren(...stages.map((stage) => {
      const row = document.createElement("div");
      row.className = "preview-payment-stage";
      const detail = document.createElement("span");
      detail.textContent = `${stage.name} · ${stage.percentage}% · ${stage.due}`;
      const amount = document.createElement("strong");
      amount.textContent = formatMoney(stage.amount);
      row.append(detail, amount);
      return row;
    }));
  }

  renderRecurringCosts(quote) {
    const root = byId("preview-recurring-costs");
    const costs = quote.recurringCostsEnabled ? quote.recurringCosts : [];
    root.replaceChildren(...costs.map((cost) => {
      const row = document.createElement("div");
      row.className = "recurring-preview-row";
      const description = document.createElement("span");
      description.textContent = `${cost.description} · ${this.frequencyLabel(cost)}`;
      const amount = document.createElement("strong");
      amount.textContent = formatMoney(cost.amount);
      row.append(description, amount);
      return row;
    }));
    byId("preview-recurring-section").hidden = costs.length === 0;
  }

  renderPackages(packages) {
    const root = byId("preview-packages");
    const options = packages.enabled ? packages.options : [];
    root.replaceChildren(...options.map((option) =>
      this.createPackagePreview(option, option.id === packages.selectedPackageId)));
    byId("preview-packages-section").hidden = options.length === 0;
  }

  createPackagePreview(option, selected) {
    const card = document.createElement("article");
    card.className = `package-preview-card${selected ? " selected" : ""}`;
    const heading = document.createElement("div");
    heading.className = "package-preview-heading";
    const title = document.createElement("h4");
    title.textContent = option.name;
    heading.append(title);
    if (option.recommended) heading.append(this.badge("Recommended"));
    if (selected) heading.append(this.badge("Selected"));
    card.append(heading);
    const description = document.createElement("p");
    description.textContent = option.description;
    card.append(description);
    if (option.features.length) card.append(this.createFeatureList(option.features));
    const price = document.createElement("strong");
    price.className = "package-preview-price";
    price.textContent = formatMoney(option.price);
    card.append(price);
    return card;
  }

  createFeatureList(features) {
    const list = document.createElement("ul");
    features.forEach((feature) => {
      const item = document.createElement("li");
      item.textContent = feature;
      list.append(item);
    });
    return list;
  }

  badge(label) {
    const badge = document.createElement("span");
    badge.className = "package-badge";
    badge.textContent = label;
    return badge;
  }

  frequencyLabel(cost) {
    return cost.frequency === "Custom" ? cost.customFrequency : cost.frequency;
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
    quotes.forEach((quote) => this.root.append(this.createRow(quote)));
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
    const status = this.createStatusSelect(quote);
    const remove = document.createElement("button");
    Object.assign(remove, { type: "button", className: "recent-delete", textContent: "Delete" });
    remove.dataset.deleteQuoteId = quote.id;
    row.append(load, status, remove);
    return row;
  }

  createStatusSelect(quote) {
    const select = document.createElement("select");
    select.className = "recent-status";
    select.dataset.quoteStatusId = quote.id;
    select.setAttribute(
      "aria-label",
      `Status for ${quote.clientName || quote.businessName || "saved quotation"}`
    );
    select.replaceChildren(...Object.values(CONFIG.QUOTE_STATUSES).map((status) => {
      const option = document.createElement("option");
      option.value = status;
      option.textContent = status[0].toUpperCase() + status.slice(1);
      return option;
    }));
    select.value = quote.status;
    return select;
  }
}
