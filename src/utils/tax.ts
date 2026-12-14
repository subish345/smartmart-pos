import type { CartItem, SaleItemSnapshot, TaxMode } from '../types/pos'
import { roundCurrency } from './currency'

export interface LineTaxCalculation {
  grossAmount: number
  taxableValue: number
  taxAmount: number
  cgst: number
  sgst: number
  lineTotal: number
}

export interface CartTaxOptions {
  billDiscount?: number
  enableIgst?: boolean
  enableRounding?: boolean
}

export interface CartTotals {
  subtotal: number
  itemDiscountTotal: number
  billDiscount: number
  taxTotal: number
  cgstTotal: number
  sgstTotal: number
  igstTotal: number
  roundingAdjustment: number
  grandTotal: number
  itemSnapshots: SaleItemSnapshot[]
}

/**
 * Calculate GST breakdown for a single line item, supporting both
 * tax-exclusive and tax-inclusive product pricing.
 */
export function calculateLineTax(params: {
  unitPrice: number
  quantity: number
  taxRate: number
  taxMode: TaxMode
  itemDiscount?: number
}): LineTaxCalculation {
  const { unitPrice, quantity, taxRate, taxMode, itemDiscount = 0 } = params
  const gross = Math.max(0, unitPrice * quantity)
  const clampedDiscount = Math.min(gross, Math.max(0, itemDiscount))
  const netAfterDiscount = gross - clampedDiscount

  if (taxRate <= 0) {
    return {
      grossAmount: roundCurrency(gross),
      taxableValue: roundCurrency(netAfterDiscount),
      taxAmount: 0,
      cgst: 0,
      sgst: 0,
      lineTotal: roundCurrency(netAfterDiscount),
    }
  }

  let taxableValue: number
  let taxAmount: number
  let lineTotal: number

  if (taxMode === 'inclusive') {
    taxableValue = netAfterDiscount / (1 + taxRate / 100)
    taxAmount = netAfterDiscount - taxableValue
    lineTotal = netAfterDiscount
  } else {
    taxableValue = netAfterDiscount
    taxAmount = taxableValue * (taxRate / 100)
    lineTotal = taxableValue + taxAmount
  }

  const roundedTax = roundCurrency(taxAmount)
  const cgst = roundCurrency(roundedTax / 2)
  const sgst = roundCurrency(roundedTax - cgst)

  return {
    grossAmount: roundCurrency(gross),
    taxableValue: roundCurrency(taxableValue),
    taxAmount: roundedTax,
    cgst,
    sgst,
    lineTotal: roundCurrency(lineTotal),
  }
}

/** Compute cart totals, CGST/SGST/IGST splits, rounding adjustment, and immutable line snapshots. */
export function calculateCartTotals(
  cart: CartItem[],
  discountOrOptions: number | CartTaxOptions = 0,
): CartTotals {
  const options: CartTaxOptions =
    typeof discountOrOptions === 'number'
      ? { billDiscount: discountOrOptions }
      : discountOrOptions

  const rawBillDiscount = options.billDiscount ?? 0
  const enableIgst = options.enableIgst ?? false
  const enableRounding = options.enableRounding ?? false

  let subtotal = 0
  let itemDiscountTotal = 0
  let taxTotal = 0
  let cgstTotal = 0
  let sgstTotal = 0
  let preBillDiscountTotal = 0

  const itemSnapshots: SaleItemSnapshot[] = cart.map((item) => {
    const calc = calculateLineTax({
      unitPrice: item.price,
      quantity: item.quantity,
      taxRate: item.taxRate,
      taxMode: item.taxMode,
      itemDiscount: item.itemDiscount,
    })

    subtotal += calc.grossAmount
    const clampedItemDiscount = roundCurrency(
      Math.min(calc.grossAmount, Math.max(0, item.itemDiscount)),
    )
    itemDiscountTotal += clampedItemDiscount
    taxTotal += calc.taxAmount
    cgstTotal += calc.cgst
    sgstTotal += calc.sgst
    preBillDiscountTotal += calc.lineTotal

    return {
      productId: item.id,
      sku: item.sku,
      name: item.name,
      unitPrice: item.price,
      costPrice: item.purchasePrice ?? 0,
      quantity: item.quantity,
      taxRate: item.taxRate,
      taxMode: item.taxMode,
      taxAmount: calc.taxAmount,
      discountAmount: clampedItemDiscount,
      lineTotal: calc.lineTotal,
    }
  })

  const roundedSubtotal = roundCurrency(subtotal)
  const roundedItemDiscount = roundCurrency(itemDiscountTotal)
  const maxBillDiscount = Math.max(0, preBillDiscountTotal)
  const billDiscount = roundCurrency(Math.min(maxBillDiscount, Math.max(0, rawBillDiscount)))
  const rawGrandTotal = roundCurrency(Math.max(0, preBillDiscountTotal - billDiscount))

  const roundedTaxTotal = roundCurrency(taxTotal)
  const finalCgst = enableIgst ? 0 : roundCurrency(cgstTotal)
  const finalSgst = enableIgst ? 0 : roundCurrency(sgstTotal)
  const finalIgst = enableIgst ? roundedTaxTotal : 0

  const finalTotal = enableRounding ? Math.round(rawGrandTotal) : rawGrandTotal
  const roundingAdjustment = enableRounding ? roundCurrency(finalTotal - rawGrandTotal) : 0

  return {
    subtotal: roundedSubtotal,
    itemDiscountTotal: roundedItemDiscount,
    billDiscount,
    taxTotal: roundedTaxTotal,
    cgstTotal: finalCgst,
    sgstTotal: finalSgst,
    igstTotal: finalIgst,
    roundingAdjustment,
    grandTotal: finalTotal,
    itemSnapshots,
  }
}
