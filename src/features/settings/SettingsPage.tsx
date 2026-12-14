import { useState } from 'react'
import { Building2, Check, Crown, History, Plus, Settings2 } from 'lucide-react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../../components/ui/Card'
import { Button } from '../../components/ui/Button'
import { Input } from '../../components/ui/Input'
import { Select } from '../../components/ui/Select'
import { Badge } from '../../components/ui/Badge'
import { Modal } from '../../components/ui/Modal'
import { useToast } from '../../components/ui/Toast'
import { DataTable, type TableColumn } from '../../components/tables/DataTable'
import { usePosStore } from '../../services/PosStoreContext'
import { hasPermission } from '../../services/permissions'
import type { AuditLogEntry, BusinessSettings, InvoiceTemplateFormat } from '../../types/pos'
import { formatINR } from '../../utils/currency'

const PLAN_TIERS = [
  {
    id: 'starter',
    name: 'Starter',
    price: 999,
    limits: '1 Branch · 5 Staff · Standard Thermal Receipts',
  },
  {
    id: 'professional',
    name: 'Professional',
    price: 2499,
    limits: '5 Branches · 25 Staff · A4 + Thermal · Profit Reports',
  },
  {
    id: 'enterprise',
    name: 'Enterprise',
    price: 5999,
    limits: 'Unlimited Branches & Staff · Custom Domain · Priority SLA',
  },
] as const

/** Business Profile, GST/Invoice Configuration, Branch Setup, SaaS Subscription, and Audit Trail. */
export function SettingsPage() {
  const {
    settings,
    branches,
    subscription,
    auditLogs,
    activeRole,
    updateSettings,
    addBranch,
  } = usePosStore()
  const { toast } = useToast()

  const canManage = hasPermission(activeRole, 'settings:manage')
  const [draft, setDraft] = useState<BusinessSettings>(settings)
  const [branchModalOpen, setBranchModalOpen] = useState(false)
  const [branchName, setBranchName] = useState('')
  const [branchCode, setBranchCode] = useState('')
  const [branchCity, setBranchCity] = useState('')
  const [branchAddress, setBranchAddress] = useState('')
  const [branchPhone, setBranchPhone] = useState('')

  async function handleSaveSettings(e: React.FormEvent) {
    e.preventDefault()
    try {
      await updateSettings(draft)
      toast({
        variant: 'success',
        title: 'Business settings saved',
        description: 'Tax, invoice template, and store profile updated.',
      })
    } catch (error) {
      toast({
        variant: 'error',
        title: 'Update blocked',
        description: error instanceof Error ? error.message : 'Permission denied.',
      })
    }
  }

  async function handleAddBranch(e: React.FormEvent) {
    e.preventDefault()
    try {
      await addBranch({
        name: branchName,
        code: branchCode.toUpperCase(),
        city: branchCity,
        address: branchAddress,
        phone: branchPhone,
        active: true,
      })
      toast({ variant: 'success', title: `Branch ${branchCode.toUpperCase()} added` })
      setBranchModalOpen(false)
      setBranchName('')
      setBranchCode('')
      setBranchCity('')
      setBranchAddress('')
      setBranchPhone('')
    } catch (error) {
      toast({
        variant: 'error',
        title: 'Unable to add branch',
        description: error instanceof Error ? error.message : 'Error',
      })
    }
  }

  const auditCols: Array<TableColumn<AuditLogEntry>> = [
    {
      key: 'time',
      header: 'Timestamp',
      render: (r) => (
        <span className="text-xs text-slate-500">
          {new Date(r.createdAt).toLocaleString('en-IN')}
        </span>
      ),
    },
    { key: 'action', header: 'Event', render: (r) => <Badge variant="neutral">{r.action}</Badge> },
    { key: 'actor', header: 'Actor', render: (r) => `${r.actorName} (${r.actorRole})` },
    { key: 'summary', header: 'Details', render: (r) => r.summary },
  ]

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-slate-900">Business Settings & Subscription</h2>
        <p className="mt-1 text-sm text-slate-500">
          Configure supermarket identity, GSTIN, invoice formats, branches, and SaaS subscription entitlements.
        </p>
      </div>

      {!canManage && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
          Restricted settings view: only <strong>Business Owner</strong> or <strong>Super Admin</strong> accounts can modify organization configuration.
        </div>
      )}

      {/* Business & Tax Form */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <Settings2 size={18} className="text-blue-600" />
            <div>
              <CardTitle>Store Profile & Tax Rules</CardTitle>
              <CardDescription>Applied across POS billing, invoices, and inventory checks</CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSaveSettings} className="space-y-5">
            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                id="set-name"
                label="Business Name"
                value={draft.businessName}
                disabled={!canManage}
                onChange={(e) => setDraft({ ...draft, businessName: e.target.value })}
              />
              <Input
                id="set-gstin"
                label="GSTIN"
                value={draft.gstin}
                disabled={!canManage}
                onChange={(e) => setDraft({ ...draft, gstin: e.target.value })}
              />
              <Input
                id="set-phone"
                label="Contact Phone"
                value={draft.phone}
                disabled={!canManage}
                onChange={(e) => setDraft({ ...draft, phone: e.target.value })}
              />
              <Input
                id="set-email"
                label="Billing Email"
                value={draft.email}
                disabled={!canManage}
                onChange={(e) => setDraft({ ...draft, email: e.target.value })}
              />
              <div className="sm:col-span-2">
                <Input
                  id="set-address"
                  label="Registered Store Address"
                  value={draft.address}
                  disabled={!canManage}
                  onChange={(e) => setDraft({ ...draft, address: e.target.value })}
                />
              </div>
              <Select
                id="set-invoice-format"
                label="Default Invoice Format"
                value={draft.defaultInvoiceFormat}
                disabled={!canManage}
                onChange={(e) =>
                  setDraft({ ...draft, defaultInvoiceFormat: e.target.value as InvoiceTemplateFormat })
                }
                options={[
                  { value: 'thermal', label: '80mm Thermal Receipt' },
                  { value: 'a4', label: 'A4 Tax Invoice' },
                ]}
              />
              <Input
                id="set-footer"
                label="Receipt Footer Message"
                value={draft.receiptFooter}
                disabled={!canManage}
                onChange={(e) => setDraft({ ...draft, receiptFooter: e.target.value })}
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <label className="flex items-center gap-2 rounded-lg border border-slate-200 p-3 text-xs font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={draft.enableIgst}
                  disabled={!canManage}
                  onChange={(e) => setDraft({ ...draft, enableIgst: e.target.checked })}
                />
                Use Interstate IGST instead of CGST/SGST
              </label>
              <label className="flex items-center gap-2 rounded-lg border border-slate-200 p-3 text-xs font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={draft.enableRounding}
                  disabled={!canManage}
                  onChange={(e) => setDraft({ ...draft, enableRounding: e.target.checked })}
                />
                Auto-round grand total to nearest ₹1
              </label>
              <label className="flex items-center gap-2 rounded-lg border border-slate-200 p-3 text-xs font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={draft.allowNegativeStock}
                  disabled={!canManage}
                  onChange={(e) => setDraft({ ...draft, allowNegativeStock: e.target.checked })}
                />
                Allow negative stock sales
              </label>
            </div>

            {canManage && (
              <div className="flex justify-end">
                <Button type="submit">Save Settings</Button>
              </div>
            )}
          </form>
        </CardContent>
      </Card>

      {/* Branches & SaaS Subscription */}
      <div className="grid gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <Building2 size={18} className="text-blue-600" />
              <div>
                <CardTitle>Store Branches</CardTitle>
                <CardDescription>
                  {branches.length} of {subscription.maxBranches} branches active
                </CardDescription>
              </div>
            </div>
            {canManage && (
              <Button size="sm" variant="outline" onClick={() => setBranchModalOpen(true)}>
                <Plus size={14} />
                Add Branch
              </Button>
            )}
          </CardHeader>
          <CardContent className="space-y-3">
            {branches.map((b) => (
              <div
                key={b.id}
                className="flex items-center justify-between rounded-lg border border-slate-200 p-3 text-xs"
              >
                <div>
                  <p className="font-bold text-slate-900">
                    {b.name} ({b.code})
                  </p>
                  <p className="text-slate-500">
                    {b.address}, {b.city} · {b.phone}
                  </p>
                </div>
                <Badge variant="success">Active</Badge>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <Crown size={18} className="text-amber-600" />
              <div>
                <CardTitle>SaaS Subscription & Entitlements</CardTitle>
                <CardDescription>
                  Current tier: <strong className="uppercase">{subscription.plan}</strong> ({subscription.status})
                </CardDescription>
              </div>
            </div>
            <Badge variant="warning">Trial Mode</Badge>
          </CardHeader>
          <CardContent className="space-y-3">
            {PLAN_TIERS.map((tier) => {
              const current = tier.id === subscription.plan
              return (
                <div
                  key={tier.id}
                  className={`flex items-center justify-between rounded-lg border p-3 text-xs ${
                    current ? 'border-blue-500 bg-blue-50/50' : 'border-slate-200'
                  }`}
                >
                  <div>
                    <p className="flex items-center gap-1.5 font-bold text-slate-900">
                      {tier.name}
                      {current && <Check size={13} className="text-blue-600" />}
                    </p>
                    <p className="text-slate-500">{tier.limits}</p>
                  </div>
                  <span className="font-bold text-slate-900">{formatINR(tier.price)}/mo</span>
                </div>
              )
            })}
            <p className="text-[11px] text-slate-500">
              Subscription billing integration is prepared for future gateway hookup; no simulated card charges are performed here.
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Immutable Audit Trail */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <History size={18} className="text-slate-600" />
            <div>
              <CardTitle>Security & Audit Log</CardTitle>
              <CardDescription>Append-only record of sensitive store actions</CardDescription>
            </div>
          </div>
        </CardHeader>
        <DataTable columns={auditCols} data={auditLogs.slice(0, 15)} getRowKey={(r) => r.id} />
      </Card>

      <Modal
        open={branchModalOpen}
        onClose={() => setBranchModalOpen(false)}
        title="Add New Store Branch"
        footer={
          <>
            <Button variant="outline" onClick={() => setBranchModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" form="add-branch-form">
              Create Branch
            </Button>
          </>
        }
      >
        <form id="add-branch-form" onSubmit={handleAddBranch} className="space-y-3">
          <Input
            id="br-name"
            label="Branch Name"
            required
            value={branchName}
            onChange={(e) => setBranchName(e.target.value)}
          />
          <Input
            id="br-code"
            label="Branch Code (e.g. BLR-03)"
            required
            value={branchCode}
            onChange={(e) => setBranchCode(e.target.value)}
          />
          <Input
            id="br-city"
            label="City"
            required
            value={branchCity}
            onChange={(e) => setBranchCity(e.target.value)}
          />
          <Input
            id="br-address"
            label="Address"
            required
            value={branchAddress}
            onChange={(e) => setBranchAddress(e.target.value)}
          />
          <Input
            id="br-phone"
            label="Phone"
            required
            value={branchPhone}
            onChange={(e) => setBranchPhone(e.target.value)}
          />
        </form>
      </Modal>
    </div>
  )
}
