import { createElement, StrictMode, type ReactNode } from 'react'
import { describe, expect, it } from 'vitest'
import { act, renderHook } from '@testing-library/react'
import { DemoStoreProvider, useDemoStore } from '../demo/DemoStoreContext'
import { isServiceRoleKey } from '../supabase/client'
import { hasPermission } from '../permissions'
import { escapeCsvCell } from '../../utils/csv'

function makeFakeJwt(role: string): string {
  const header = btoa(JSON.stringify({ alg: 'HS256', typ: 'JWT' }))
  const payload = btoa(JSON.stringify({ role, iss: 'supabase' }))
  return `${header}.${payload}.signature`
}

describe('Security & Business Integrity Validation', () => {
  it('detects Supabase service_role JWTs to prevent accidental browser exposure', () => {
    expect(isServiceRoleKey(makeFakeJwt('service_role'))).toBe(true)
    expect(isServiceRoleKey(makeFakeJwt('anon'))).toBe(false)
    expect(isServiceRoleKey('sb_publishable_demo_key')).toBe(false)
  })

  it('enforces RBAC permissions across roles and blocks unauthorized actions', () => {
    expect(hasPermission('cashier', 'settings:manage')).toBe(false)
    expect(hasPermission('cashier', 'inventory:adjust')).toBe(false)
    expect(hasPermission('cashier', 'sales:refund')).toBe(false)
    expect(hasPermission('manager', 'inventory:adjust')).toBe(true)
    expect(hasPermission('manager', 'settings:manage')).toBe(false)
    expect(hasPermission('business_owner', 'settings:manage')).toBe(true)

    const { result } = renderHook(() => useDemoStore(), { wrapper: DemoStoreProvider })
    act(() => {
      result.current.setActiveRole('cashier')
    })

    expect(() =>
      result.current.updateSettings({ ...result.current.settings, businessName: 'Tampered' }),
    ).toThrow(/Permission denied/i)

    expect(() =>
      result.current.recordStockAdjustment({
        productId: result.current.products[0].id,
        type: 'adjustment_add',
        quantity: 10,
        reason: 'Unauthorized cashier edit',
      }),
    ).toThrow(/Permission denied/i)
  })

  it('prevents duplicate invoices via idempotency keys and blocks overselling stock', () => {
    const { result } = renderHook(() => useDemoStore(), { wrapper: DemoStoreProvider })
    const salt = result.current.products.find((p) => p.sku === 'GRC-SALT-1K')!
    expect(salt.stock).toBe(3)

    let firstSaleId = ''
    let secondSaleId = ''
    act(() => {
      const s1 = result.current.completeDemoSale({
        idempotencyKey: 'idem-test-001',
        cart: [{ ...salt, quantity: 2, itemDiscount: 0 }],
        customerName: 'Walk-in Customer',
        billDiscount: 0,
        paymentMethod: 'Cash',
      })
      const s2 = result.current.completeDemoSale({
        idempotencyKey: 'idem-test-001',
        cart: [{ ...salt, quantity: 2, itemDiscount: 0 }],
        customerName: 'Walk-in Customer',
        billDiscount: 0,
        paymentMethod: 'Cash',
      })
      firstSaleId = s1.id
      secondSaleId = s2.id
    })

    expect(firstSaleId).toBe(secondSaleId)
    const updatedSalt = result.current.products.find((p) => p.sku === 'GRC-SALT-1K')!
    expect(updatedSalt.stock).toBe(1)

    expect(() =>
      result.current.completeDemoSale({
        idempotencyKey: 'idem-test-002',
        cart: [{ ...updatedSalt, quantity: 2, itemDiscount: 0 }],
        customerName: 'Walk-in Customer',
        billDiscount: 0,
        paymentMethod: 'Cash',
      }),
    ).toThrow(/Insufficient stock/i)
  })

  it('preserves historical invoice prices after product updates and archives referenced SKUs', () => {
    const { result } = renderHook(() => useDemoStore(), { wrapper: DemoStoreProvider })
    const atta = result.current.products.find((p) => p.sku === 'GRC-ATTA-5K')!

    let invoiceId = ''
    act(() => {
      const sale = result.current.completeDemoSale({
        idempotencyKey: 'idem-hist-001',
        cart: [{ ...atta, quantity: 1, itemDiscount: 0 }],
        customerName: 'Arun Kumar',
        billDiscount: 0,
        paymentMethod: 'Cash',
      })
      invoiceId = sale.id
    })

    // Update product price in catalog
    act(() => {
      result.current.upsertProduct({
        id: atta.id,
        sku: atta.sku,
        barcode: atta.barcode,
        name: atta.name,
        category: atta.category,
        unit: atta.unit,
        purchasePrice: atta.purchasePrice,
        price: 350,
        taxRate: atta.taxRate,
        taxMode: atta.taxMode,
        minStock: atta.minStock,
        active: true,
      })
    })

    const historicalSale = result.current.sales.find((s) => s.id === invoiceId)!
    expect(historicalSale.items[0].unitPrice).toBe(280)

    // Referenced product must be archived rather than permanently deleted
    let outcome: 'archived' | 'deleted' = 'deleted'
    act(() => {
      outcome = result.current.archiveOrDeleteProduct(atta.id)
    })
    expect(outcome).toBe('archived')
    expect(result.current.products.find((p) => p.id === atta.id)?.active).toBe(false)
  })

  it('neutralizes spreadsheet formula injection in CSV exports', () => {
    expect(escapeCsvCell('=CMD("calc")')).toBe('"\'=CMD(""calc"")"')
    expect(escapeCsvCell('+SUM(A1:A2)')).toBe("'+SUM(A1:A2)")
    expect(escapeCsvCell('Normal Product')).toBe('Normal Product')
  })

  it('creates exactly one stock movement per sold item even under React StrictMode', () => {
    const strictWrapper = ({ children }: { children: ReactNode }) =>
      createElement(StrictMode, null, createElement(DemoStoreProvider, null, children))
    const { result } = renderHook(() => useDemoStore(), { wrapper: strictWrapper })
    const initialMovements = result.current.movements.length
    const atta = result.current.products.find((p) => p.sku === 'GRC-ATTA-5K')!
    const coke = result.current.products.find((p) => p.sku === 'BEV-COKE-750')!

    act(() => {
      result.current.completeDemoSale({
        idempotencyKey: 'strict-mode-test-001',
        cart: [
          { ...atta, quantity: 1, itemDiscount: 0 },
          { ...coke, quantity: 1, itemDiscount: 0 },
        ],
        customerName: 'Walk-in Customer',
        billDiscount: 0,
        paymentMethod: 'Cash',
      })
    })

    expect(result.current.movements.length - initialMovements).toBe(2)
  })
})
