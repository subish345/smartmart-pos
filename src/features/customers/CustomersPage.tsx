import { useMemo, useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { Award, Search, UserPlus } from 'lucide-react'
import { Card, CardHeader } from '../../components/ui/Card'
import { Button } from '../../components/ui/Button'
import { Input } from '../../components/ui/Input'
import { Badge } from '../../components/ui/Badge'
import { Modal } from '../../components/ui/Modal'
import { useToast } from '../../components/ui/Toast'
import { DataTable, type TableColumn } from '../../components/tables/DataTable'
import { usePosStore } from '../../services/PosStoreContext'
import type { Customer } from '../../types/pos'
import { formatINR } from '../../utils/currency'

const customerSchema = z.object({
  name: z.string().trim().min(2, 'Customer name is required'),
  phone: z.string().trim().min(7, 'Valid phone number is required'),
  email: z.string().trim().email('Invalid email address').optional().or(z.literal('')),
  address: z.string().trim().optional(),
})

type CustomerFormValues = z.infer<typeof customerSchema>

/** Customer Directory, Loyalty Tracking, and Purchase History Lookup. */
export function CustomersPage() {
  const { customers, sales, addCustomer } = usePosStore()
  const { toast } = useToast()
  const [search, setSearch] = useState('')
  const [createOpen, setCreateOpen] = useState(false)
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null)

  const form = useForm<CustomerFormValues>({
    resolver: zodResolver(customerSchema),
    defaultValues: { name: '', phone: '', email: '', address: '' },
  })

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return customers
    return customers.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        (c.email?.toLowerCase().includes(q) ?? false),
    )
  }, [customers, search])

  const selectedCustomerSales = useMemo(() => {
    if (!selectedCustomer) return []
    return sales.filter(
      (s) =>
        s.customerId === selectedCustomer.id ||
        s.customerName.toLowerCase() === selectedCustomer.name.toLowerCase(),
    )
  }, [sales, selectedCustomer])

  async function onSubmitCustomer(values: CustomerFormValues) {
    try {
      const created = await addCustomer(values)
      toast({
        variant: 'success',
        title: 'Customer registered',
        description: `${created.name} added to SmartMart customer directory.`,
      })
      form.reset()
      setCreateOpen(false)
    } catch (error) {
      toast({
        variant: 'error',
        title: 'Registration failed',
        description: error instanceof Error ? error.message : 'Unable to register customer.',
      })
    }
  }

  const columns: Array<TableColumn<Customer>> = [
    {
      key: 'name',
      header: 'Customer',
      render: (row) => (
        <div>
          <p className="font-semibold text-slate-900">{row.name}</p>
          {row.address && <p className="text-xs text-slate-400">{row.address}</p>}
        </div>
      ),
    },
    {
      key: 'contact',
      header: 'Phone / Email',
      render: (row) => (
        <div className="text-xs">
          <p className="font-medium text-slate-800">{row.phone}</p>
          {row.email && <p className="text-slate-400">{row.email}</p>}
        </div>
      ),
    },
    {
      key: 'loyalty',
      header: 'Loyalty Points',
      align: 'center',
      render: (row) => (
        <Badge variant="primary">
          <Award size={12} />
          {row.loyaltyPoints} pts
        </Badge>
      ),
    },
    {
      key: 'orders',
      header: 'Orders',
      align: 'right',
      render: (row) => row.ordersCount,
    },
    {
      key: 'total',
      header: 'Lifetime Spend',
      align: 'right',
      render: (row) => <span className="font-semibold text-slate-900">{formatINR(row.totalPurchases)}</span>,
    },
    {
      key: 'history',
      header: 'History',
      align: 'right',
      render: (row) => (
        <Button size="sm" variant="outline" onClick={() => setSelectedCustomer(row)}>
          View Purchases
        </Button>
      ),
    },
  ]

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">Customers & Loyalty</h2>
          <p className="mt-1 text-sm text-slate-500">
            Search registered shoppers, inspect lifetime spend, or serve walk-in customers at billing.
          </p>
        </div>
        <Button onClick={() => setCreateOpen(true)}>
          <UserPlus size={16} />
          Register Customer
        </Button>
      </div>

      <Card>
        <CardHeader>
          <div className="w-full max-w-md">
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by customer name, phone, or email..."
              leftIcon={<Search size={16} />}
            />
          </div>
          <Badge variant="neutral">{filtered.length} registered customers</Badge>
        </CardHeader>

        <DataTable
          columns={columns}
          data={filtered}
          getRowKey={(row) => row.id}
          emptyMessage="No matching customers found."
        />
      </Card>

      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Register Customer"
        description="Registered customers earn 1 loyalty point per ₹100 billed."
        footer={
          <>
            <Button variant="outline" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" form="customer-create-form">
              Save Customer
            </Button>
          </>
        }
      >
        <form
          id="customer-create-form"
          onSubmit={form.handleSubmit(onSubmitCustomer)}
          className="space-y-4"
        >
          <Input
            id="cust-name"
            label="Full Name"
            error={form.formState.errors.name?.message}
            {...form.register('name')}
          />
          <Input
            id="cust-phone"
            label="Phone Number"
            placeholder="+91 98450 00000"
            error={form.formState.errors.phone?.message}
            {...form.register('phone')}
          />
          <Input
            id="cust-email"
            label="Email (Optional)"
            error={form.formState.errors.email?.message}
            {...form.register('email')}
          />
          <Input id="cust-address" label="Address (Optional)" {...form.register('address')} />
        </form>
      </Modal>

      <Modal
        open={Boolean(selectedCustomer)}
        onClose={() => setSelectedCustomer(null)}
        title={selectedCustomer ? `${selectedCustomer.name} — Purchase History` : ''}
        description={
          selectedCustomer
            ? `${selectedCustomer.phone} · ${selectedCustomer.loyaltyPoints} loyalty points`
            : undefined
        }
        size="lg"
      >
        {selectedCustomerSales.length === 0 ? (
          <p className="py-6 text-center text-sm text-slate-500">
            No invoices recorded for this customer in the current session.
          </p>
        ) : (
          <div className="space-y-3">
            {selectedCustomerSales.map((sale) => (
              <div
                key={sale.id}
                className="flex items-center justify-between rounded-lg border border-slate-200 p-3 text-sm"
              >
                <div>
                  <p className="font-semibold text-blue-600">{sale.invoiceNumber}</p>
                  <p className="text-xs text-slate-500">
                    {new Date(sale.createdAt).toLocaleString('en-IN')} · {sale.paymentMethod}
                  </p>
                </div>
                <div className="text-right">
                  <p className="font-bold text-slate-900">{formatINR(sale.total)}</p>
                  <Badge variant={sale.status === 'Completed' ? 'success' : 'warning'}>
                    {sale.status}
                  </Badge>
                </div>
              </div>
            ))}
          </div>
        )}
      </Modal>
    </div>
  )
}
