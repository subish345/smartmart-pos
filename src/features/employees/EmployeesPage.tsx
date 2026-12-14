import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { ShieldCheck, UserPlus } from 'lucide-react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../../components/ui/Card'
import { Button } from '../../components/ui/Button'
import { Input } from '../../components/ui/Input'
import { Select } from '../../components/ui/Select'
import { Badge } from '../../components/ui/Badge'
import { Modal } from '../../components/ui/Modal'
import { useToast } from '../../components/ui/Toast'
import { DataTable, type TableColumn } from '../../components/tables/DataTable'
import { usePosStore } from '../../services/PosStoreContext'
import { getRoleLabel, getRolePermissionsList, hasPermission } from '../../services/permissions'
import type { EmployeeAccount, UserRole } from '../../types/pos'

const employeeSchema = z.object({
  name: z.string().trim().min(2, 'Name is required'),
  email: z.string().trim().email('Valid email is required'),
  role: z.enum(['super_admin', 'business_owner', 'manager', 'cashier']),
  branchId: z.string().min(1),
})

type EmployeeFormValues = z.infer<typeof employeeSchema>

/** Employee Accounts, Branch Access, and Role-Based Permission Matrix. */
export function EmployeesPage() {
  const {
    employees,
    branches,
    activeRole,
    setActiveRole,
    subscription,
    upsertEmployee,
  } = usePosStore()
  const { toast } = useToast()
  const [modalOpen, setModalOpen] = useState(false)

  const canManage = hasPermission(activeRole, 'employees:manage')

  const form = useForm<EmployeeFormValues>({
    resolver: zodResolver(employeeSchema),
    defaultValues: {
      name: '',
      email: '',
      role: 'cashier',
      branchId: branches[0]?.id ?? '',
    },
  })

  async function onSubmitEmployee(values: EmployeeFormValues) {
    try {
      if (employees.length >= subscription.maxEmployees) {
        throw new Error(
          `Current ${subscription.plan} plan allows up to ${subscription.maxEmployees} employees.`,
        )
      }
      await upsertEmployee({
        name: values.name,
        email: values.email,
        role: values.role,
        branchIds: [values.branchId],
        active: true,
      })
      toast({
        variant: 'success',
        title: 'Employee added (Demo)',
        description: `${values.name} assigned as ${getRoleLabel(values.role)}.`,
      })
      form.reset()
      setModalOpen(false)
    } catch (error) {
      toast({
        variant: 'error',
        title: 'Action denied',
        description: error instanceof Error ? error.message : 'Unable to add employee.',
      })
    }
  }

  const columns: Array<TableColumn<EmployeeAccount>> = [
    {
      key: 'name',
      header: 'Employee',
      render: (row) => (
        <div>
          <p className="font-semibold text-slate-900">{row.name}</p>
          <p className="text-xs text-slate-500">{row.email}</p>
        </div>
      ),
    },
    {
      key: 'role',
      header: 'Role',
      render: (row) => (
        <Badge
          variant={
            row.role === 'business_owner' || row.role === 'super_admin'
              ? 'primary'
              : row.role === 'manager'
                ? 'warning'
                : 'neutral'
          }
        >
          {getRoleLabel(row.role)}
        </Badge>
      ),
    },
    {
      key: 'branches',
      header: 'Authorized Branches',
      render: (row) =>
        row.branchIds
          .map((id) => branches.find((b) => b.id === id)?.code ?? id)
          .join(', '),
    },
    {
      key: 'status',
      header: 'Status',
      render: (row) => (
        <Badge variant={row.active ? 'success' : 'neutral'}>
          {row.active ? 'Active' : 'Disabled'}
        </Badge>
      ),
    },
  ]

  const roles: UserRole[] = ['super_admin', 'business_owner', 'manager', 'cashier']

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">Employee & Role Management</h2>
          <p className="mt-1 text-sm text-slate-500">
            Manage store staff, branch assignments, and backend-enforced RBAC permissions.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="w-full sm:w-64">
            <Select
              aria-label="Demo role preview"
              value={activeRole}
              onChange={(e) => setActiveRole(e.target.value as UserRole)}
              options={roles.map((r) => ({ value: r, label: `Preview as: ${getRoleLabel(r)}` }))}
            />
          </div>
          {canManage && (
            <Button onClick={() => setModalOpen(true)}>
              <UserPlus size={16} />
              Add Employee
            </Button>
          )}
        </div>
      </div>

      <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
        <ShieldCheck size={16} className="mt-0.5 shrink-0 text-amber-700" />
        <p>
          <strong>Security Note:</strong> The role preview dropdown above demonstrates RBAC UI scoping in Demonstration Mode. In production Supabase mode, permissions are strictly enforced via PostgreSQL Row Level Security (RLS) and SECURITY DEFINER RPCs.
        </p>
      </div>

      <Card>
        <CardHeader>
          <div>
            <CardTitle>Staff Directory</CardTitle>
            <CardDescription>
              {employees.length} of {subscription.maxEmployees} employee seats used ({subscription.plan} plan)
            </CardDescription>
          </div>
        </CardHeader>
        <DataTable columns={columns} data={employees} getRowKey={(r) => r.id} />
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Role Capabilities Overview</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          {roles.map((role) => (
            <div key={role} className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
              <p className="font-bold text-slate-900">{getRoleLabel(role)}</p>
              <ul className="mt-2.5 space-y-1 text-xs text-slate-600">
                {getRolePermissionsList(role).map((perm) => (
                  <li key={perm}>• {perm}</li>
                ))}
              </ul>
            </div>
          ))}
        </CardContent>
      </Card>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Add Store Employee"
        footer={
          <>
            <Button variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" form="employee-create-form">
              Save Employee
            </Button>
          </>
        }
      >
        <form
          id="employee-create-form"
          onSubmit={form.handleSubmit(onSubmitEmployee)}
          className="space-y-4"
        >
          <Input
            id="emp-name"
            label="Full Name"
            error={form.formState.errors.name?.message}
            {...form.register('name')}
          />
          <Input
            id="emp-email"
            label="Work Email"
            error={form.formState.errors.email?.message}
            {...form.register('email')}
          />
          <Select
            id="emp-role"
            label="Role"
            options={[
              { value: 'cashier', label: 'Cashier' },
              { value: 'manager', label: 'Store Manager' },
              { value: 'business_owner', label: 'Business Owner' },
            ]}
            {...form.register('role')}
          />
          <Select
            id="emp-branch"
            label="Assigned Branch"
            options={branches.map((b) => ({ value: b.id, label: b.name }))}
            {...form.register('branchId')}
          />
        </form>
      </Modal>
    </div>
  )
}
