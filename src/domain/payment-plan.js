/** Validates the payment stages before a quotation is saved. */
export function validatePaymentStages(stages) {
  if (!Array.isArray(stages) || stages.length === 0) {
    throw new Error("Add at least one payment stage.");
  }
  stages.forEach((stage, index) => {
    if (!stage.name.trim() || !stage.due.trim()) {
      throw new Error(`Complete the name and due date for payment stage ${index + 1}.`);
    }
    if (!Number.isFinite(stage.percentage) || stage.percentage < 0 || stage.percentage > 100) {
      throw new Error(`Payment stage ${index + 1} must be between 0% and 100%.`);
    }
  });
  const total = stages.reduce((sum, stage) => sum + stage.percentage, 0);
  if (Math.abs(total - 100) > 0.001) {
    throw new Error(`Payment stages must total 100% (currently ${total}%).`);
  }
}
