import { CONFIG } from "./config.js";
import {
  createDepositStages, LineItem, Quotation, RecurringCost, ServicePackage
} from "./domain/quotation.js";
import { FormView, ItemsEditorView, PreviewView, RecentListView, Toast } from "./ui/views.js";
import {
  DepositCalculatorView, PackagesEditorView, PaymentTermsEditorView, RecurringCostsEditorView
} from "./ui/quotation-options.js";
import { byId } from "./ui/dom.js";

/** Coordinates user events and delegates behavior to injected services and views. */
export class AppController {
  constructor({ service, keyStore, store, calculator }) {
    Object.assign(this, { service, keyStore, store });
    this.form = new FormView();
    this.editor = new ItemsEditorView(byId("item-list"));
    this.preview = new PreviewView(calculator);
    this.recurringEditor = new RecurringCostsEditorView(byId("recurring-cost-list"));
    this.paymentEditor = new PaymentTermsEditorView(byId("payment-stage-list"), calculator);
    this.packageEditor = new PackagesEditorView(byId("package-editor"));
    this.depositCalculator = new DepositCalculatorView(calculator);
    this.recent = new RecentListView(byId("recent-list"));
    this.toast = new Toast(byId("generation-status"));
    this.refinementToast = new Toast(byId("refinement-status"));
    this.budgetFitToast = new Toast(byId("budget-fit-status"));
    this.store.subscribe((quote, options) => this.render(quote, options));
  }

  start() {
    this.form.initializeProfessions();
    try {
      const quote = new Quotation({
        ...this.store.getState(),
        quoteNumber: this.nextQuoteNumber()
      });
      this.store.dispatch(quote);
    } catch (error) {
      this.toast.show(`Could not read saved quote numbers: ${error.message}`, "error");
    }
    this.form.populate(this.store.getState());
    this.bindEvents();
    this.render(this.store.getState());
    this.syncKeyLabel();
  }

  render(quote, options = {}) {
    if (!options.previewOnly) {
      this.editor.render(quote);
      this.recurringEditor.render(quote);
      this.paymentEditor.render(quote);
      this.packageEditor.render(quote);
    }
    this.paymentEditor.renderAmounts(quote);
    this.depositCalculator.render(quote);
    this.preview.render(quote);
    this.renderBudgetFitSummary(quote);
    this.renderRecent();
  }

  renderRecent() {
    try {
      this.recent.render(this.service.loadRecent());
    } catch (error) {
      this.toast.show(`Could not load saved quotations: ${error.message}`, "error");
    }
  }

  bindEvents() {
    byId("generate-button").addEventListener("click", () => this.generate());
    byId("add-item-button").addEventListener("click", () => this.addItem());
    byId("item-list").addEventListener("input", (event) => this.updateItem(event));
    byId("item-list").addEventListener("change", (event) => this.updateIncluded(event));
    byId("item-list").addEventListener("click", (event) => this.deleteItem(event));
    byId("add-recurring-cost-button").addEventListener("click", () => this.addRecurringCost());
    byId("recurring-costs-enabled").addEventListener("change", () => this.toggleRecurringCosts());
    byId("recurring-cost-list").addEventListener("input", (event) => this.updateRecurringCost(event));
    byId("recurring-cost-list").addEventListener("change", (event) => this.updateRecurringCost(event));
    byId("recurring-cost-list").addEventListener("click", (event) => this.deleteRecurringCost(event));
    byId("payment-arrangement").addEventListener("change", () => this.changePaymentArrangement());
    byId("payment-stage-list").addEventListener("input", (event) => this.updatePaymentStage(event));
    byId("payment-stage-list").addEventListener("change", (event) => this.updatePaymentStage(event));
    byId("payment-stage-list").addEventListener("click", (event) => this.deletePaymentStage(event));
    byId("add-payment-stage-button").addEventListener("click", () => this.addPaymentStage());
    byId("deposit-percent").addEventListener("input", () => this.updateDeposit());
    byId("packages-enabled").addEventListener("change", () => this.togglePackages());
    byId("package-editor").addEventListener("input", (event) => this.updatePackage(event));
    byId("package-editor").addEventListener("change", (event) => this.handlePackageChange(event));
    byId("package-editor").addEventListener("click", (event) => this.deletePackage(event));
    byId("add-package-button").addEventListener("click", () => this.addPackage());
    this.bindFormEvents();
    this.bindActionEvents();
  }

  bindFormEvents() {
    this.form.fields.forEach((input) =>
      input.addEventListener("input", () => this.updateForm()));
    this.form.profession.addEventListener("change", () => this.updateForm());
    this.form.vat.addEventListener("change", () => this.updateForm());
    this.form.withholding.addEventListener("change", () => this.updateForm());
    this.form.acceptance.addEventListener("change", () => this.updateForm());
  }

  bindActionEvents() {
    byId("save-button").addEventListener("click", () => this.save());
    byId("new-button").addEventListener("click", () => this.newQuote());
    byId("print-button").addEventListener("click", () => window.print());
    byId("open-key-button").addEventListener("click", () => this.openKeyDialog());
    byId("key-form").addEventListener("submit", (event) => this.saveKey(event));
    byId("clear-key-button").addEventListener("click", () => this.clearKey());
    byId("refine-button").addEventListener("click", () => this.refine());
    byId("budget-fit-button").addEventListener("click", () => this.fitBudget());
    byId("recent-list").addEventListener("click", (event) => this.handleRecentClick(event));
    byId("recent-list").addEventListener("change", (event) =>
      this.handleRecentStatusChange(event));
  }

  updateForm() {
    const current = this.store.getState();
    const taxPolicyId = this.form.vat.checked
      ? CONFIG.TAX_POLICY_IDS.vat
      : CONFIG.TAX_POLICY_IDS.none;
    const request = this.form.readRequest();
    const scopeChanged = request.description !== current.description ||
      request.profession !== current.profession;
    const quote = {
      ...current,
      ...request,
      taxPolicyId,
      budgetFitSummary: scopeChanged ? "" : current.budgetFitSummary
    };
    this.form.renderProfessionConsiderations();
    this.store.dispatch(quote, { previewOnly: true });
  }

  updateItem(event) {
    const input = event.target;
    if (!input.dataset.field || input.dataset.field === "included") return;
    const quote = this.store.getState();
    const index = Number(input.dataset.index);
    if (!quote.items[index]) return;
    const value = input.type === "number"
      ? Math.max(CONFIG.MIN_NUMBER, Number(input.value) || CONFIG.MIN_NUMBER)
      : input.value;
    const items = quote.items.map((item, itemIndex) =>
      itemIndex === index ? { ...item, [input.dataset.field]: value } : item);
    this.store.dispatch({ ...quote, items, budgetFitSummary: "" }, { previewOnly: true });
  }

  updateIncluded(event) {
    const input = event.target;
    if (input.dataset.field !== "included") return;
    const quote = this.store.getState();
    const index = Number(input.dataset.index);
    const items = quote.items.map((item, itemIndex) =>
      itemIndex === index ? { ...item, included: input.checked } : item);
    this.store.dispatch({ ...quote, items, budgetFitSummary: "" }, { previewOnly: true });
  }

  toggleRecurringCosts() {
    const quote = this.store.getState();
    this.store.dispatch({
      ...quote,
      recurringCostsEnabled: byId("recurring-costs-enabled").checked
    });
  }

  addRecurringCost() {
    const quote = this.store.getState();
    if (quote.recurringCosts.length >= CONFIG.MAX_RECURRING_COSTS) return;
    this.store.dispatch({
      ...quote,
      recurringCostsEnabled: true,
      recurringCosts: [...quote.recurringCosts, new RecurringCost({ frequency: "Monthly" })]
    });
    const inputs = byId("recurring-cost-list").querySelectorAll('input[data-field="description"]');
    inputs[inputs.length - 1]?.focus();
  }

  updateRecurringCost(event) {
    const input = event.target;
    if (!input.dataset.field || input.dataset.index === undefined) return;
    const quote = this.store.getState();
    const index = Number(input.dataset.index);
    if (!quote.recurringCosts[index]) return;
    const value = input.type === "number"
      ? Math.max(CONFIG.MIN_NUMBER, Number(input.value) || CONFIG.MIN_NUMBER)
      : input.value;
    if (input.type === "number") input.value = String(value);
    const recurringCosts = quote.recurringCosts.map((cost, costIndex) =>
      costIndex === index ? { ...cost, [input.dataset.field]: value } : cost);
    this.store.dispatch(
      { ...quote, recurringCosts },
      { previewOnly: input.dataset.field !== "frequency" }
    );
  }

  deleteRecurringCost(event) {
    const button = event.target.closest("[data-delete-cost-index]");
    if (!button) return;
    const quote = this.store.getState();
    const recurringCosts = quote.recurringCosts.filter((_, index) =>
      index !== Number(button.dataset.deleteCostIndex));
    this.store.dispatch({
      ...quote,
      recurringCosts,
      recurringCostsEnabled: recurringCosts.length > 0
    });
  }

  changePaymentArrangement() {
    const quote = this.store.getState();
    const arrangement = byId("payment-arrangement").value;
    const stages = CONFIG.PAYMENT_PRESETS[arrangement] || quote.paymentStages;
    this.updatePaymentPlan(quote, stages, arrangement);
  }

  updatePaymentStage(event) {
    const input = event.target;
    if (!input.dataset.field || input.dataset.index === undefined) return;
    const quote = this.store.getState();
    const index = Number(input.dataset.index);
    if (!quote.paymentStages[index]) return;
    const value = input.dataset.field === "percentage"
      ? Math.min(100, Math.max(0, Number(input.value) || 0))
      : input.value;
    if (input.dataset.field === "percentage") input.value = String(value);
    let stages = quote.paymentStages.map((stage, stageIndex) =>
      stageIndex === index ? { ...stage, [input.dataset.field]: value } : stage);
    if (index === 0 && input.dataset.field === "percentage") {
      stages = this.balancePaymentStages(stages, value);
    }
    this.updatePaymentPlan(quote, stages, "custom", { previewOnly: true });
  }

  updatePaymentPlan(quote, stages, arrangement, options = {}) {
    const paymentStages = stages.map((stage) => ({ ...stage }));
    this.store.dispatch({
      ...quote,
      paymentArrangement: arrangement,
      paymentStages,
      depositPercent: paymentStages[0]?.percentage ?? 0
    }, options);
  }

  addPaymentStage() {
    const quote = this.store.getState();
    if (quote.paymentStages.length >= CONFIG.MAX_PAYMENT_STAGES) return;
    this.updatePaymentPlan(quote, [
      ...quote.paymentStages,
      { name: "New stage", percentage: 0, due: "" }
    ], "custom");
  }

  deletePaymentStage(event) {
    const button = event.target.closest("[data-delete-stage-index]");
    if (!button) return;
    const quote = this.store.getState();
    if (quote.paymentStages.length === 1) {
      return this.toast.show("A quotation needs at least one payment stage.", "error");
    }
    const stages = quote.paymentStages.filter((_, index) =>
      index !== Number(button.dataset.deleteStageIndex));
    this.updatePaymentPlan(quote, stages, "custom");
  }

  updateDeposit() {
    const input = byId("deposit-percent");
    const percentage = Math.min(100, Math.max(0, Number(input.value) || 0));
    input.value = String(percentage);
    const quote = this.store.getState();
    const stages = this.balancePaymentStages(quote.paymentStages, percentage);
    this.updatePaymentPlan(quote, stages, "custom", { previewOnly: true });
  }

  balancePaymentStages(stages, firstPercentage) {
    const next = stages.map((stage) => ({ ...stage }));
    if (next.length === 1 && firstPercentage < 100) {
      next.push({ name: "Final payment", percentage: 100 - firstPercentage, due: "Upon completion" });
    }
    if (next.length === 1) return [{ ...next[0], percentage: 100 }];
    next[0].percentage = firstPercentage;
    const remainder = 100 - firstPercentage;
    const otherTotal = next.slice(1).reduce((sum, stage) => sum + stage.percentage, 0);
    let assigned = 0;
    for (let index = 1; index < next.length; index += 1) {
      const percent = index === next.length - 1
        ? remainder - assigned
        : otherTotal ? remainder * next[index].percentage / otherTotal : 0;
      next[index].percentage = Math.round(percent * 100) / 100;
      assigned += next[index].percentage;
    }
    return next;
  }

  togglePackages() {
    const quote = this.store.getState();
    this.store.dispatch({
      ...quote,
      packages: { ...quote.packages, enabled: byId("packages-enabled").checked }
    });
  }

  addPackage() {
    const quote = this.store.getState();
    if (quote.packages.options.length >= CONFIG.MAX_PACKAGES) return;
    const options = [...quote.packages.options, new ServicePackage({
      name: "New package"
    })];
    this.store.dispatch({
      ...quote,
      packages: { ...quote.packages, enabled: true, options }
    });
  }

  updatePackage(event) {
    const input = event.target;
    if (!input.dataset.field || input.dataset.index === undefined) return;
    const quote = this.store.getState();
    const index = Number(input.dataset.index);
    if (!quote.packages.options[index]) return;
    let value = input.value;
    if (input.dataset.field === "price") {
      value = Math.max(CONFIG.MIN_NUMBER, Number(value) || CONFIG.MIN_NUMBER);
      input.value = String(value);
    }
    if (input.dataset.field === "features") {
      value = value.split(/\r?\n/).map((feature) => feature.trim()).filter(Boolean);
    }
    const options = quote.packages.options.map((option, optionIndex) =>
      optionIndex === index ? { ...option, [input.dataset.field]: value } : option);
    this.store.dispatch(
      { ...quote, packages: { ...quote.packages, options } },
      { previewOnly: true }
    );
  }

  handlePackageChange(event) {
    const input = event.target;
    const action = input.dataset.packageAction;
    if (!action) return;
    const quote = this.store.getState();
    const index = Number(input.dataset.index);
    const options = quote.packages.options.map((option, optionIndex) => ({
      ...option,
      recommended: action === "recommended"
        ? optionIndex === index && input.checked
        : option.recommended
    }));
    const packages = { ...quote.packages, options };
    if (action === "selected") packages.selectedPackageId = input.dataset.packageId;
    this.store.dispatch({ ...quote, packages });
  }

  deletePackage(event) {
    const button = event.target.closest("[data-delete-package-index]");
    if (!button) return;
    const quote = this.store.getState();
    const index = Number(button.dataset.deletePackageIndex);
    const removed = quote.packages.options[index];
    const options = quote.packages.options.filter((_, optionIndex) => optionIndex !== index);
    const selectedPackageId = removed?.id === quote.packages.selectedPackageId
      ? null
      : quote.packages.selectedPackageId;
    this.store.dispatch({
      ...quote,
      packages: {
        ...quote.packages,
        options,
        selectedPackageId,
        enabled: options.length > 0 && quote.packages.enabled
      }
    });
  }

  addItem() {
    const quote = this.store.getState();
    this.store.dispatch({
      ...quote,
      items: [...quote.items, new LineItem({ qty: 1 })],
      budgetFitSummary: ""
    });
    const inputs = byId("item-list").querySelectorAll('input[data-field="item"]');
    inputs[inputs.length - 1]?.focus();
  }

  deleteItem(event) {
    const button = event.target.closest("[data-delete-index]");
    if (!button) return;
    const quote = this.store.getState();
    const items = quote.items.filter((_, index) => index !== Number(button.dataset.deleteIndex));
    this.store.dispatch({ ...quote, items, budgetFitSummary: "" });
  }

  async generate() {
    const request = this.form.readRequest();
    if (!request.description) return this.toast.show("Describe the job first.", "error");
    this.setLoading(true);
    try {
      await this.service.generateQuote(request);
      this.setActiveStep(2);
      const message = this.keyStore.has()
        ? "Quotation generated. Review before sharing."
        : "Demo quotation loaded. Add a key for AI-generated items.";
      this.toast.show(message, "success");
    } catch (error) {
      this.toast.show(error.message, "error");
    } finally {
      this.setLoading(false);
    }
  }

  async refine() {
    const field = byId("refinement-instruction");
    const instruction = field.value.trim();
    if (!instruction) {
      return this.refinementToast.show("Describe the change you want Gemini to make.", "error");
    }
    if (!this.keyStore.has()) {
      return this.refinementToast.show("Add a Gemini API key to refine this quotation.", "error");
    }
    this.setRefining(true);
    this.refinementToast.show("Gemini is refining your quotation...");
    try {
      await this.service.refineQuote(instruction);
      field.value = "";
      this.refinementToast.show("Revision applied. Review the updated items.", "success");
    } catch (error) {
      this.refinementToast.show(error.message, "error");
    } finally {
      this.setRefining(false);
    }
  }

  async fitBudget() {
    const field = byId("budget-fit-amount");
    const budget = Number(field.value);
    if (!this.keyStore.has()) {
      return this.budgetFitToast.show("Add a Gemini API key to fit a quotation to a budget.", "error");
    }
    this.setBudgetFitLoading(true);
    this.budgetFitToast.show("Gemini is adjusting the scope to your budget...");
    try {
      await this.service.fitBudget(budget);
      this.budgetFitToast.show("Budget fit complete. Review the scope changes below.", "success");
    } catch (error) {
      this.budgetFitToast.show(error.message, "error");
    } finally {
      this.setBudgetFitLoading(false);
    }
  }

  setBudgetFitLoading(isLoading) {
    const button = byId("budget-fit-button");
    button.disabled = isLoading || !this.keyStore.has();
    byId("budget-fit-amount").disabled = isLoading;
    button.replaceChildren();
    if (isLoading) button.append(this.spinner());
    button.append(document.createTextNode(
      isLoading ? " Gemini is fitting the budget..." : "Fit quote to budget"
    ));
  }

  renderBudgetFitSummary(quote) {
    const summary = byId("budget-fit-summary");
    summary.textContent = quote.budgetFitSummary || "";
    summary.hidden = !summary.textContent;
  }

  setRefining(isLoading) {
    const button = byId("refine-button");
    button.disabled = isLoading || !this.keyStore.has();
    button.replaceChildren();
    if (isLoading) button.append(this.spinner());
    button.append(document.createTextNode(
      isLoading ? " Gemini is refining..." : "Refine with AI"
    ));
  }

  setLoading(isLoading) {
    const button = byId("generate-button");
    button.disabled = isLoading;
    button.replaceChildren();
    if (isLoading) button.append(this.spinner());
    const label = isLoading ? " Gemini is thinking..." : "✦ Generate quotation with AI";
    button.append(document.createTextNode(label));
    if (isLoading) this.toast.show("Gemini is thinking...");
  }

  spinner() {
    const span = document.createElement("span");
    span.className = "loading-spinner";
    return span;
  }

  save() {
    try {
      this.service.saveQuote();
      this.toast.show("Quotation saved on this device.", "success");
    } catch (error) {
      this.toast.show(`Could not save quotation: ${error.message}`, "error");
    }
  }

  newQuote() {
    try {
      const quote = new Quotation({
        businessName: this.store.getState().businessName,
        businessPhone: this.store.getState().businessPhone,
        businessEmail: this.store.getState().businessEmail,
        businessTin: this.store.getState().businessTin,
        profession: this.store.getState().profession,
        quoteNumber: this.nextQuoteNumber()
      });
      this.store.dispatch(quote);
      this.form.populate(quote);
      this.setActiveStep(1);
      this.toast.show("New quotation started.");
    } catch (error) {
      this.toast.show(`Could not start a new quotation: ${error.message}`, "error");
    }
  }

  nextQuoteNumber() {
    return this.service.loadRecent().reduce((highest, quote) =>
      Math.max(highest, Number(quote.quoteNumber) || 0), 0) + 1;
  }

  openKeyDialog() {
    byId("api-key").value = this.keyStore.get();
    byId("key-dialog").showModal();
  }

  saveKey(event) {
    event.preventDefault();
    try {
      this.keyStore.set(byId("api-key").value.trim());
      byId("key-dialog").close();
      this.syncKeyLabel();
      this.toast.show("Gemini key saved for this browser session.", "success");
    } catch (error) {
      this.toast.show(`Could not save API key: ${error.message}`, "error");
    }
  }

  clearKey() {
    try {
      this.keyStore.clear();
      byId("api-key").value = "";
      byId("key-dialog").close();
      this.syncKeyLabel();
      this.toast.show("API key cleared. Demo mode is ready.");
    } catch (error) {
      this.toast.show(`Could not clear API key: ${error.message}`, "error");
    }
  }

  syncKeyLabel() {
    const hasKey = this.keyStore.has();
    byId("open-key-button").textContent = hasKey
      ? "Gemini key saved"
      : "Add Gemini API key";
    byId("refine-button").disabled = !hasKey;
    byId("budget-fit-button").disabled = !hasKey;
    byId("refinement-key-note").hidden = hasKey;
  }

  setActiveStep(number) {
    byId("step-describe").classList.toggle("active", number === 1);
    byId("step-review").classList.toggle("active", number === 2);
  }

  handleRecentClick(event) {
    const deleteButton = event.target.closest("[data-delete-quote-id]");
    if (deleteButton) return this.deleteQuote(deleteButton.dataset.deleteQuoteId);
    const loadButton = event.target.closest("[data-quote-id]");
    if (loadButton) this.loadQuote(loadButton.dataset.quoteId);
  }

  handleRecentStatusChange(event) {
    const select = event.target.closest("[data-quote-status-id]");
    if (!select) return;
    try {
      const quote = this.service.updateQuoteStatus(
        select.dataset.quoteStatusId,
        select.value
      );
      if (this.store.getState().id === quote.id) {
        this.store.dispatch({ ...this.store.getState(), status: quote.status });
      } else {
        this.renderRecent();
      }
      this.toast.show(`Quotation marked ${this.statusLabel(quote.status)}.`, "success");
    } catch (error) {
      this.renderRecent();
      this.toast.show(`Could not update quotation status: ${error.message}`, "error");
    }
  }

  statusLabel(status) {
    return status[0].toUpperCase() + status.slice(1);
  }

  loadQuote(id) {
    try {
      const quote = this.service.loadQuote(id);
      if (!quote) throw new Error("Saved quotation not found.");
      const loaded = new Quotation(quote);
      this.store.dispatch(loaded);
      this.form.populate(loaded);
      this.setActiveStep(2);
      this.toast.show("Saved quotation loaded.", "success");
    } catch (error) {
      this.toast.show(`Could not load quotation: ${error.message}`, "error");
    }
  }

  deleteQuote(id) {
    try {
      this.service.deleteQuote(id);
      this.renderRecent();
      this.toast.show("Saved quotation deleted.", "success");
    } catch (error) {
      this.toast.show(`Could not delete quotation: ${error.message}`, "error");
    }
  }
}
