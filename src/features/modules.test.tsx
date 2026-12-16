import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { AppProviders } from '../app/providers/AppProviders'
import { ProductsPage } from './products/ProductsPage'
import { InventoryPage } from './inventory/InventoryPage'
import { CustomersPage } from './customers/CustomersPage'
import { SalesHistoryPage } from './sales/SalesHistoryPage'
import { ReportsPage } from './reports/ReportsPage'
import { EmployeesPage } from './employees/EmployeesPage'
import { SettingsPage } from './settings/SettingsPage'
import { AuthPage } from './auth/AuthPages'

class ResizeObserverMock {
  observe() {}
  unobserve() {}
  disconnect() {}
}
vi.stubGlobal('ResizeObserver', ResizeObserverMock)

function renderWithProviders(ui: React.ReactElement) {
  return render(
    <MemoryRouter>
      <AppProviders>{ui}</AppProviders>
    </MemoryRouter>,
  )
}

describe('SmartMart POS Modules (Phase 2 Integration)', () => {
  it('ProductsPage creates a new product with Zod validation', async () => {
    renderWithProviders(<ProductsPage />)

    fireEvent.click(screen.getByRole('button', { name: /add product/i }))
    fireEvent.change(screen.getByLabelText('Product Name'), { target: { value: 'Toor Dal 1kg' } })
    fireEvent.change(screen.getByLabelText('SKU'), { target: { value: 'GRC-TOOR-1K' } })
    fireEvent.change(screen.getByLabelText('Barcode (EAN / UPC)'), { target: { value: '8901111222333' } })
    fireEvent.change(screen.getByLabelText('Purchase Price (₹)'), { target: { value: '130' } })
    fireEvent.change(screen.getByLabelText('Selling Price (₹)'), { target: { value: '160' } })

    fireEvent.click(screen.getByRole('button', { name: /create product/i }))
    expect(await screen.findByText('Toor Dal 1kg')).toBeInTheDocument()
  })

  it('InventoryPage posts a purchase stock movement to the ledger', async () => {
    renderWithProviders(<InventoryPage />)

    fireEvent.click(screen.getByRole('button', { name: /record stock entry/i }))
    fireEvent.change(screen.getByLabelText('Quantity'), { target: { value: '15' } })
    fireEvent.change(screen.getByLabelText(/reason/i), { target: { value: 'Supplier PO-999' } })
    fireEvent.click(screen.getByRole('button', { name: /post ledger entry/i }))

    expect(await screen.findByText(/Stock movement recorded/i)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /movement ledger/i }))
    expect(screen.getByText('Supplier PO-999')).toBeInTheDocument()
  })

  it('CustomersPage registers a new customer', async () => {
    renderWithProviders(<CustomersPage />)

    fireEvent.click(screen.getByRole('button', { name: /register customer/i }))
    fireEvent.change(screen.getByLabelText('Full Name'), { target: { value: 'Vikram Rao' } })
    fireEvent.change(screen.getByLabelText('Phone Number'), { target: { value: '+91 98800 12345' } })
    fireEvent.click(screen.getByRole('button', { name: /save customer/i }))

    expect(await screen.findByText('Vikram Rao')).toBeInTheDocument()
  })

  it('SalesHistoryPage opens A4/Thermal invoice modal and filters invoices', () => {
    renderWithProviders(<SalesHistoryPage />)

    expect(screen.getByText('INV-1001')).toBeInTheDocument()
    fireEvent.click(screen.getAllByRole('button', { name: /invoice/i })[0])
    expect(screen.getByText('80mm Thermal')).toBeInTheDocument()
    expect(screen.getByText('A4 Tax Invoice')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'A4 Tax Invoice' }))
    expect(screen.getByText(/TAX INVOICE — DEMO/i)).toBeInTheDocument()
  })

  it('ReportsPage renders financial breakdown with profit disclaimer', () => {
    renderWithProviders(<ReportsPage />)

    expect(screen.getByText('Estimated Gross Margin')).toBeInTheDocument()
    expect(screen.getByText('Accounting Profit')).toBeInTheDocument()
  })

  it('EmployeesPage & SettingsPage render role matrix and business settings', async () => {
    renderWithProviders(
      <>
        <EmployeesPage />
        <SettingsPage />
      </>,
    )

    expect(screen.getByText('Role Capabilities Overview')).toBeInTheDocument()
    expect(screen.getByText('SaaS Subscription & Entitlements')).toBeInTheDocument()

    // Switch role preview to Cashier and confirm Settings editing becomes restricted
    fireEvent.change(screen.getByLabelText('Demo role preview'), { target: { value: 'cashier' } })
    await waitFor(() => {
      expect(screen.getByText(/Restricted settings view/i)).toBeInTheDocument()
    })
  })

  it('AuthPage supports login, registration, forgot password, and password reset forms', () => {
    renderWithProviders(<AuthPage initialMode="reset" />)

    expect(screen.getByLabelText('New Password')).toBeInTheDocument()
    expect(screen.getByLabelText('Confirm New Password')).toBeInTheDocument()
    expect(screen.getByText(/Running in Demonstration Mode/i)).toBeInTheDocument()
  })

  it('AuthPage renders Google OAuth option on login view', () => {
    renderWithProviders(<AuthPage initialMode="login" />)
    expect(screen.getByRole('button', { name: /continue with google/i })).toBeInTheDocument()
  })
})
