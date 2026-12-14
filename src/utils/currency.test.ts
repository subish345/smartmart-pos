import { describe, expect, it } from 'vitest'
import { formatINR, roundCurrency } from './currency'

describe('currency utilities', () => {
  it('rounds floating-point currency values reliably', () => {
    expect(roundCurrency(10.005)).toBe(10.01)
    expect(roundCurrency(123.456)).toBe(123.46)
  })

  it('formats Indian Rupee amounts with en-IN grouping', () => {
    expect(formatINR(124500)).toBe('₹1,24,500.00')
    expect(formatINR(48250, { minimumFractionDigits: 0, maximumFractionDigits: 0 })).toBe(
      '₹48,250',
    )
  })
})
