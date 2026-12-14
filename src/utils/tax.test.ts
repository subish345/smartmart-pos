import { describe, expect, it } from 'vitest'
import type { CartItem } from '../types/pos'
import { calculateCartTotals, calculateLineTax } from './tax'

const exclusiveItem: CartItem = {
  id: 'p-1',
  sku: 'GRC-ATTA-5K',
  barcode: '8901725123451',
  name: 'Aashirvaad Atta 5kg',
  category: 'Grocery',
  unit: 'pack',
  purchasePrice: 242,
  price: 280,
  taxRate: 5,
  taxMode: 'exclusive',
  minStock: 10,
  stock: 24,
  active: true,
  quantity: 2,
  itemDiscount: 0,
}

const inclusiveItem: CartItem = {
  id: 'p-2',
  sku: 'BEV-COKE-750',
  barcode: '8901764012273',
  name: 'Coca Cola 750ml',
  category: 'Beverages',
  unit: 'bottle',
  purchasePrice: 30,
  price: 40,
  taxRate: 28,
  taxMode: 'inclusive',
  minStock: 12,
  stock: 30,
  active: true,
  quantity: 1,
  itemDiscount: 0,
}

describe('GST tax engine', () => {
  it('computes exclusive GST and splits into CGST + SGST', () => {
    const line = calculateLineTax({
      unitPrice: exclusiveItem.price,
      quantity: exclusiveItem.quantity,
      taxRate: exclusiveItem.taxRate,
      taxMode: exclusiveItem.taxMode,
    })

    expect(line.taxableValue).toBe(560)
    expect(line.taxAmount).toBe(28)
    expect(line.cgst).toBe(14)
    expect(line.sgst).toBe(14)
    expect(line.lineTotal).toBe(588)
  })

  it('extracts inclusive GST without inflating MRP', () => {
    const line = calculateLineTax({
      unitPrice: inclusiveItem.price,
      quantity: inclusiveItem.quantity,
      taxRate: inclusiveItem.taxRate,
      taxMode: inclusiveItem.taxMode,
    })

    expect(line.lineTotal).toBe(40)
    expect(line.taxableValue).toBe(31.25)
    expect(line.taxAmount).toBe(8.75)
    expect(line.cgst).toBe(4.38)
    expect(line.sgst).toBe(4.37)
  })

  it('combines mixed GST rates in cart and caps bill discount', () => {
    const totals = calculateCartTotals([exclusiveItem, inclusiveItem], 10000)

    expect(totals.subtotal).toBe(600)
    expect(totals.taxTotal).toBe(36.75)
    expect(totals.billDiscount).toBe(628)
    expect(totals.grandTotal).toBe(0)
  })

  it('supports IGST mode and nearest-rupee rounding adjustment', () => {
    const totals = calculateCartTotals([inclusiveItem], {
      enableIgst: true,
      enableRounding: true,
    })

    expect(totals.cgstTotal).toBe(0)
    expect(totals.sgstTotal).toBe(0)
    expect(totals.igstTotal).toBe(8.75)
    expect(totals.grandTotal).toBe(40)
    expect(totals.roundingAdjustment).toBe(0)

    const oddTotals = calculateCartTotals([{ ...exclusiveItem, price: 281, quantity: 1 }], {
      enableRounding: true,
    })
    // 281 * 1.05 = 295.05 -> rounds to 295, adjustment -0.05
    expect(oddTotals.grandTotal).toBe(295)
    expect(oddTotals.roundingAdjustment).toBe(-0.05)
  })

  it('preserves immutable item snapshots including costPrice at sale time', () => {
    const totals = calculateCartTotals([exclusiveItem], 10)
    expect(totals.grandTotal).toBe(578)
    expect(totals.itemSnapshots).toHaveLength(1)
    expect(totals.itemSnapshots[0].sku).toBe('GRC-ATTA-5K')
    expect(totals.itemSnapshots[0].unitPrice).toBe(280)
    expect(totals.itemSnapshots[0].costPrice).toBe(242)
  })
})
