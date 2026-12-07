import { CONFIG } from "./config.js";
import { LineItem, Quotation } from "./domain/quotation.js";
import { FormView, ItemsEditorView, PreviewView, RecentListView, Toast } from "./ui/views.js";
import { byId } from "./ui/dom.js";

/** Coordinates user events and delegates behavior to injected services and views. */
export class AppController {
  constructor({ service, keyStore, store, calculator }) {
    Object.assign(this, { service, keyStore, store });
    this.form = new FormView();
    this.editor = new ItemsEditorView(byId("item-list"));
    this.preview = new PreviewView(calculator);
    this.recent = new RecentListView(byId("recent-list"));
    this.toast = new Toast(byId("generation-status"));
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
    if (!options.previewOnly) this.editor.render(quote);
    this.preview.render(quote);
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
    byId("item-list").addEventListener("change", (event) => this.handleItemChange(event));
    byId("item-list").addEventListener("click", (event) => this.deleteItem(event));
    this.bindFormEvents();
    this.bindActionEvents();
  }

  bindFormEvents() {
    this.form.fields.forEach((input) =>
      input.addEventListener("input", () => this.updateForm()));
    this.form.profession.addEventListener("change", () => this.updateForm());
    this.form.vat.addEventListener("change", () => this.updateForm());
    this.form.withholding.addEventListener("change", () => this.updateForm());
  }

  bindActionEvents() {
    byId("save-button").addEventListener("click", () => this.save());
    byId("new-button").addEventListener("click", () => this.newQuote());
    byId("print-button").addEventListener("click", () => window.print());
    byId("open-key-button").addEventListener("click", () => this.openKeyDialog());
    byId("key-form").addEventListener("submit", (event) => this.saveKey(event));
    byId("clear-key-button").addEventListener("click", () => this.clearKey());
    byId("recent-list").addEventListener("click", (event) => this.handleRecentClick(event));
  }

  updateForm() {
    const taxPolicyId = this.form.vat.checked
      ? CONFIG.TAX_POLICY_IDS.vat
      : CONFIG.TAX_POLICY_IDS.none;
    const quote = { ...this.store.getState(), ...this.form.readRequest(), taxPolicyId };
    this.form.renderProfessionConsiderations();
    this.store.dispatch(quote, { previewOnly: true });
  }

  handleItemChange(event) {
    if (event.target.dataset.field === "included") return this.updateIncluded(event);
    this.updateItem(event);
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
    this.store.dispatch({ ...quote, items }, { previewOnly: true });
  }

  updateIncluded(event) {
    const input = event.target;
    if (input.dataset.field !== "included") return;
    const quote = this.store.getState();
    const index = Number(input.dataset.index);
    const items = quote.items.map((item, itemIndex) =>
      itemIndex === index ? { ...item, included: input.checked } : item);
    this.store.dispatch({ ...quote, items }, { previewOnly: true });
  }

  addItem() {
    const quote = this.store.getState();
    this.store.dispatch({ ...quote, items: [...quote.items, new LineItem({ qty: 1 })] });
    const inputs = byId("item-list").querySelectorAll('input[data-field="item"]');
    inputs[inputs.length - 1]?.focus();
  }

  deleteItem(event) {
    const button = event.target.closest("[data-delete-index]");
    if (!button) return;
    const quote = this.store.getState();
    const items = quote.items.filter((_, index) => index !== Number(button.dataset.deleteIndex));
    this.store.dispatch({ ...quote, items });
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
    byId("open-key-button").textContent = this.keyStore.has()
      ? "Gemini key saved"
      : "Add Gemini API key";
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
