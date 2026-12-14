import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import App from './App'

// Mock ResizeObserver for Recharts ResponsiveContainer in jsdom
class ResizeObserverMock {
  observe() {}
  unobserve() {}
  disconnect() {}
}
vi.stubGlobal('ResizeObserver', ResizeObserverMock)

describe('SmartMart POS Application Shell', () => {
  it('renders Demonstration Mode banner, navigates to Billing POS, and reflects sale on Dashboard', async () => {
    window.history.pushState({}, '', '/')
    render(<App />)

    expect(screen.getByText(/DEMO ENVIRONMENT/i)).toBeInTheDocument()
    expect(screen.getByText('₹48,250')).toBeInTheDocument()
    expect(screen.getByText('186')).toBeInTheDocument()

    // Navigate to Billing POS via New Sale
    fireEvent.click(screen.getAllByRole('button', { name: /new sale/i })[0])
    expect(screen.getByText(/Product Catalog/i)).toBeInTheDocument()

    // Sell 1x Aashirvaad Atta 5kg (₹280 + 5% GST = ₹294)
    fireEvent.click(screen.getByRole('button', { name: /Aashirvaad Atta 5kg/i }))
    fireEvent.change(screen.getByLabelText('Customer'), { target: { value: 'Kavita N' } })
    fireEvent.click(screen.getByRole('button', { name: /complete sale/i }))

    expect(await screen.findByText('TAX INVOICE — DEMO')).toBeInTheDocument()

    // Return to Dashboard via sidebar nav and confirm live demo totals updated
    fireEvent.click(screen.getByRole('link', { name: /dashboard/i }))
    expect(screen.getByText('₹48,544')).toBeInTheDocument()
    expect(screen.getByText('187')).toBeInTheDocument()
    expect(screen.getByText('Kavita N')).toBeInTheDocument()
  })

  it('renders full Product Catalog module for /products route', async () => {
    window.history.pushState({}, '', '/products')
    render(<App />)

    expect(await screen.findByRole('heading', { name: 'Product Catalog' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /add product/i })).toBeInTheDocument()
  })
})
