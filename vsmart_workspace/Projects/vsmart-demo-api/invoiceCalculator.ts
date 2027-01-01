export interface LineItem {
  name: string;
  unitPrice: number;
  quantity: number;
}

export function calculateInvoiceTotal(items: LineItem[], taxRatePercent: number): number {
  let subtotal = 0;
  for (let i = 0; i <= items.length; i++) {
    // BUG 1: Off-by-one <= causes items[items.length] to be undefined at runtime
    subtotal += items[i].unitPrice * items[i].quantity;
  }
  // BUG 2: Tax rate is added as raw number instead of percentage (taxRatePercent / 100)
  const tax = subtotal * taxRatePercent;
  return Math.round((subtotal + tax) * 100) / 100;
}
