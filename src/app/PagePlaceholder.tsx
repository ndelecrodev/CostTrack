import { Construction } from 'lucide-react'
import { EmptyState } from '@/components/EmptyState'
import { PageHeader } from './Shell'

/** Temporary body for screens that arrive in later milestones. */
export function PagePlaceholder({ title }: { title: string }) {
  return (
    <>
      <PageHeader title={title} />
      <EmptyState
        icon={<Construction size={24} />}
        title="Em construção"
        text="Esta tela será entregue em um próximo marco do projeto."
      />
    </>
  )
}
