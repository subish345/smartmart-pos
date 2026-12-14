import { describe, expect, it } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { AppProviders } from '../../app/providers/AppProviders'
import { BillingPage } from './BillingPage'

function renderBilling() {
  return render(
    <AppProviders>
      <BillingPage />
    </AppProviders>,
  )
}

describe('BillingPage', () => {
  it('adds product to cart, enforces stock limit, and completes demo checkout', async () => {
    renderBilling()

    // Tata Salt 1kg has stock 3 and price 25, GST 0%
    const saltButton = screen.getByRole('button', { name: /Tata Salt 1kg/i })
    fireEvent.click(saltButton)
    fireEvent.click(saltButton)
    fireEvent.click(saltButton)
    // Fourth click must not exceed stock of 3
    fireEvent.click(saltButton)

    const qtyInput = screen.getByLabelText(/^Tata Salt 1kg quantity$/i) as HTMLInputElement
    expect(qtyInput.value).toBe('3')

    const completeButton = screen.getByRole('button', { name: /Complete Sale/i })
    fireEvent.click(completeButton)

    // Receipt view appears clearly labelled as demo
    expect(await screen.findByText(/TAX INVOICE — DEMO/i)).toBeInTheDocument()
    expect(
      screen.getByText(/Demonstration invoice — not a valid GST tax invoice/i),
    ).toBeInTheDocument()
  })

  it('filters catalog by barcode and adds exact match on Enter', () => {
    renderBilling()

    const searchInput = screen.getByLabelText(/Search products by name, SKU, or barcode/i)
    fireEvent.change(searchInput, { target: { value: '8901725123451' } })
    fireEvent.keyDown(searchInput, { key: 'Enter', code: 'Enter' })

    expect(screen.getByLabelText(/^Aashirvaad Atta 5kg quantity$/i)).toBeInTheDocument()
  })

  it('rejects split payment when tender sum does not match grand total', () => {
    renderBilling()

    fireEvent.click(screen.getByRole('button', { name: /Aashirvaad Atta 5kg/i }))
    fireEvent.click(screen.getByRole('button', { name: /^Split$/i }))

    const cashInput = screen.getByLabelText(/cash/i)
    fireEvent.change(cashInput, { target: { value: '100' } })

    fireEvent.click(screen.getByRole('button', { name: /Complete Sale/i }))
    expect(screen.getByText('Split tender mismatch')).toBeInTheDocument()
    expect(screen.queryByText(/TAX INVOICE — DEMO/i)).not.toBeInTheDocument()
  })
})
