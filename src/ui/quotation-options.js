import { CONFIG } from "../config.js";
import { formatMoney, createId } from "../domain/format.js";
import { byId } from "./dom.js";

function createField({ type, value, label, index, field, min, max, step }) {
  const input = document.createElement("input");
  Object.assign(input, { type, value, placeholder: label });
  input.setAttribute("aria-label", label);
  input.dataset.index = index;
  input.dataset.field = field;
  if (type === "number") {
    input.min = String(min ?? CONFIG.MIN_NUMBER);
    if (max !== undefined) input.max = String(max);
    input.step = String(step ?? CONFIG.PRICE_STEP);
  }
  return input;
}

function createDeleteButton(label, attribute, index) {
  const button = document.createElement("button");
  Object.assign(button, { type: "button", className: "delete-button", textContent: "×" });
  button.dataset[attribute] = index;
  button.setAttribute("aria-label", `Delete ${label}`);
  return button;
}

function emptyMessage(message) {
  const text = document.createElement("p");
  text.className = "optional-empty";
  text.textContent = message;
  return text;
}

/** Edits recurring costs without including them in the project total. */
export class RecurringCostsEditorView {
  constructor(root) {
    this.root = root;
    this.enabled = byId("recurring-costs-enabled");
  }

  render(quote) {
    this.enabled.checked = quote.recurringCostsEnabled;
    this.root.hidden = !quote.recurringCostsEnabled;
    this.root.replaceChildren();
    if (quote.recurringCostsEnabled && !quote.recurringCosts.length) {
      this.root.append(emptyMessage("Add a recurring cost to show it in the quotation."));
    }
    quote.recurringCosts.forEach((cost, index) => {
      this.root.append(this.createRow(cost, index));
    });
    byId("add-recurring-cost-button").disabled =
      quote.recurringCosts.length >= CONFIG.MAX_RECURRING_COSTS;
  }

  createRow(cost, index) {
    const row = document.createElement("div");
    row.className = "recurring-cost-row";
    row.append(
      createField({ type: "text", value: cost.description, label: "Description", index, field: "description" }),
      createField({ type: "number", value: cost.amount, label: "Amount (UGX)", index, field: "amount" }),
      this.createFrequencySelect(cost.frequency, index),
      this.createCustomFrequency(cost.customFrequency, cost.frequency, index),
      createDeleteButton("recurring cost", "deleteCostIndex", index)
    );
    return row;
  }

  createFrequencySelect(value, index) {
    const select = document.createElement("select");
    select.setAttribute("aria-label", "Billing frequency");
    select.dataset.index = index;
    select.dataset.field = "frequency";
    CONFIG.RECURRING_FREQUENCIES.forEach((frequency) => {
      const option = document.createElement("option");
      option.value = frequency;
      option.textContent = frequency;
      select.append(option);
    });
    select.value = value;
    return select;
  }

  createCustomFrequency(value, frequency, index) {
    const input = createField({
      type: "text", value, label: "Custom billing frequency", index, field: "customFrequency"
    });
    input.hidden = frequency !== "Custom";
    return input;
  }
}

/** Edits payment stages; calculated amounts are refreshed without replacing inputs. */
export class PaymentTermsEditorView {
  constructor(root, calculator) {
    this.root = root;
    this.calculator = calculator;
    this.arrangement = byId("payment-arrangement");
  }

  render(quote) {
    this.arrangement.value = quote.paymentArrangement;
    this.root.replaceChildren(...quote.paymentStages.map((stage, index) =>
      this.createRow(stage, index)));
    byId("add-payment-stage-button").disabled =
      quote.paymentStages.length >= CONFIG.MAX_PAYMENT_STAGES;
    this.renderAmounts(quote);
  }

  renderAmounts(quote) {
    const totals = this.calculator.calculate(quote);
    totals.paymentStages.forEach((stage, index) => {
      const amount = this.root.querySelector(`[data-stage-amount="${index}"]`);
      const percent = this.root.querySelector(
        `[data-index="${index}"][data-field="percentage"]`
      );
      if (amount) amount.textContent = formatMoney(stage.amount);
      if (percent && percent !== document.activeElement) {
        percent.value = String(quote.paymentStages[index].percentage);
      }
    });
    const percentage = quote.paymentStages.reduce((sum, stage) => sum + stage.percentage, 0);
    const summary = byId("payment-percentage-total");
    summary.textContent = `Total: ${percentage}%`;
    summary.classList.toggle("invalid", Math.abs(percentage - 100) > 0.001);
  }

  createRow(stage, index) {
    const row = document.createElement("div");
    row.className = "payment-stage-row";
    row.append(
      createField({ type: "text", value: stage.name, label: "Stage name", index, field: "name" }),
      createField({
        type: "number", value: stage.percentage, label: "Percent",
        index, field: "percentage", min: 0, max: 100, step: 0.1
      }),
      createField({ type: "text", value: stage.due, label: "When due", index, field: "due" }),
      this.createAmount(index),
      createDeleteButton("payment stage", "deleteStageIndex", index)
    );
    return row;
  }

  createAmount(index) {
    const amount = document.createElement("output");
    amount.className = "payment-stage-amount";
    amount.dataset.stageAmount = index;
    amount.textContent = formatMoney(0);
    return amount;
  }
}

/** Edits alternative packages; package prices remain outside the itemized total. */
export class PackagesEditorView {
  constructor(root) {
    this.root = root;
    this.enabled = byId("packages-enabled");
  }

  render(quote) {
    this.enabled.checked = quote.packages.enabled;
    this.root.hidden = !quote.packages.enabled;
    byId("add-package-button").hidden = !quote.packages.enabled;
    this.root.replaceChildren();
    if (quote.packages.enabled && !quote.packages.options.length) {
      this.root.append(emptyMessage("Add packages to show alternatives in the quotation."));
    }
    quote.packages.options.forEach((option, index) =>
      this.root.append(this.createRow(option, index, quote.packages.selectedPackageId)));
    byId("add-package-button").disabled =
      quote.packages.options.length >= CONFIG.MAX_PACKAGES;
  }

  createRow(option, index, selectedPackageId) {
    const row = document.createElement("article");
    row.className = "package-edit-row";
    row.append(
      createField({ type: "text", value: option.name, label: "Package name", index, field: "name" }),
      this.createTextarea("description", "Package description", option.description, index),
      this.createTextarea("features", "Included features (one per line)", option.features.join("\n"), index),
      createField({ type: "number", value: option.price, label: "Price (UGX)", index, field: "price" }),
      this.createPackageChoice("recommended", "Recommended", option.recommended, option.id, index),
      this.createPackageChoice("selected", "Selected option", selectedPackageId === option.id, option.id, index),
      createDeleteButton(option.name || "package", "deletePackageIndex", index)
    );
    return row;
  }

  createTextarea(field, label, value, index) {
    const textarea = document.createElement("textarea");
    Object.assign(textarea, { value, placeholder: label, rows: field === "features" ? 3 : 2 });
    textarea.setAttribute("aria-label", label);
    textarea.dataset.index = index;
    textarea.dataset.field = field;
    return textarea;
  }

  createPackageChoice(field, label, checked, packageId, index) {
    const wrapper = document.createElement("label");
    wrapper.className = "package-choice";
    const input = document.createElement("input");
    input.type = field === "selected" ? "radio" : "checkbox";
    input.checked = checked;
    input.name = field === "selected" ? "selected-package" : "";
    input.dataset.index = index;
    input.dataset.packageId = packageId;
    input.dataset.packageAction = field;
    wrapper.append(input, document.createTextNode(label));
    return wrapper;
  }
}

/** Shows the live final total, deposit and remaining balance in the editor. */
export class DepositCalculatorView {
  constructor(calculator) {
    this.calculator = calculator;
  }

  render(quote) {
    const totals = this.calculator.calculate(quote);
    byId("deposit-percent").value = String(totals.paymentPercent);
    byId("deposit-quote-total").textContent = formatMoney(totals.total);
    byId("deposit-amount").textContent = formatMoney(totals.deposit);
    byId("deposit-balance").textContent = formatMoney(totals.balance);
  }
}
