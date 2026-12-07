import { CONFIG, DEMO_QUOTE } from "./config.js";
import { PriceCalculator } from "./domain/price-calculator.js";
import { TaxPolicy, VatTaxPolicy } from "./domain/tax-policy.js";
import { Quotation } from "./domain/quotation.js";
import { KeyStore, QuoteRepository } from "./services/browser-storage.js";
import { createQuoteGenerator, GeminiQuoteGenerator, GeminiResponseAdapter, DemoQuoteGenerator } from "./services/gemini.js";
import { QuoteService } from "./services/quote-service.js";
import { Store } from "./state/store.js";
import { AppController } from "./app-controller.js";

function createApplication() {
  const keyStore = new KeyStore(window.sessionStorage, window.localStorage);
  const repository = new QuoteRepository(window.localStorage);
  const store = new Store(new Quotation(DEMO_QUOTE));
  const taxPolicies = new Map([
    [CONFIG.TAX_POLICY_IDS.none, new TaxPolicy()],
    [CONFIG.TAX_POLICY_IDS.vat, new VatTaxPolicy()]
  ]);
  const calculator = new PriceCalculator(taxPolicies);
  const generatorRegistry = {
    gemini: () => new GeminiQuoteGenerator({
      keyStore,
      responseAdapter: new GeminiResponseAdapter(),
      fetchImpl: window.fetch.bind(window)
    }),
    demo: () => new DemoQuoteGenerator()
  };
  const generatorFactory = () => createQuoteGenerator(generatorRegistry, keyStore);
  const service = new QuoteService({ repository, store, generatorFactory, calculator });
  return new AppController({ service, keyStore, store, calculator });
}

createApplication().start();
