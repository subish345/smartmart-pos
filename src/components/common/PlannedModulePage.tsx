import { useNavigate } from 'react-router-dom'
import { Layers } from 'lucide-react'
import { Card, CardContent } from '../ui/Card'
import { Button } from '../ui/Button'
import { Badge } from '../ui/Badge'

interface PlannedModulePageProps {
  title: string
  description: string
  milestone?: string
}

/** Honest status page for modules scheduled in upcoming development milestones. */
export function PlannedModulePage({
  title,
  description,
  milestone = 'Phase 2 — Demo Frontend',
}: PlannedModulePageProps) {
  const navigate = useNavigate()

  return (
    <Card className="mx-auto max-w-2xl">
      <CardContent className="flex flex-col items-center py-12 text-center">
        <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
          <Layers size={24} />
        </div>
        <Badge variant="primary" className="mt-4">
          {milestone}
        </Badge>
        <h2 className="mt-3 text-xl font-bold text-slate-900">{title}</h2>
        <p className="mt-2 max-w-md text-sm text-slate-500">{description}</p>

        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Button onClick={() => navigate('/billing')}>Open Billing Terminal</Button>
          <Button variant="outline" onClick={() => navigate('/')}>
            Return to Dashboard
          </Button>
        </div>
      </CardContent>
    </Card>
  )
}
