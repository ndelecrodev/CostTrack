import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Info, Plus, UserMinus } from 'lucide-react'
import { ForbiddenScreen } from '@/app/ErrorScreens'
import { ROLE_LABEL } from '@/app/nav'
import { PageHeader } from '@/app/Shell'
import { Button, IconButton } from '@/components/Button'
import { Dialog } from '@/components/Dialog'
import { Skeleton } from '@/components/Skeleton'
import { StatusChip } from '@/components/StatusChip'
import { useToast } from '@/components/Toast'
import b from '@/components/ui.module.css'
import { friendlyError } from '@/lib/errors'
import { Picture } from '@/components/Picture'
import { workspaceInitials } from '@/features/workspaces/avatar'
import { useWorkspace } from '@/features/workspaces/WorkspaceContext'
import type { Member, MemberRole } from './api'
import { AddMemberDrawer } from './AddMemberDrawer'
import { useMembers, useRemoveMember, useSetRole } from './hooks'
import { ROLE_HELP, formatLastSeen } from './labels'
import s from './team.module.css'

const ROLES: MemberRole[] = ['admin', 'gestor', 'leitor']

export function TeamPage({ mode = 'list' }: { mode?: 'list' | 'add' }) {
  const { current, user } = useWorkspace()
  const ws = current.id
  const navigate = useNavigate()
  const toast = useToast()
  const members = useMembers(ws)
  const setRole = useSetRole(ws)
  const remove = useRemoveMember(ws)
  const [toRemove, setToRemove] = useState<Member | null>(null)

  // The database is the real barrier; this keeps people out of a screen they cannot use.
  if (current.role !== 'admin') {
    return <ForbiddenScreen roleLabel={ROLE_LABEL[current.role]} home={`/e/${ws}`} />
  }

  async function changeRole(m: Member, role: MemberRole) {
    try {
      await setRole.mutateAsync({ userId: m.userId, role })
      toast.show(`${m.name} agora é ${ROLE_LABEL[role].toLowerCase()} neste espaço.`)
    } catch (err) {
      toast.show(friendlyError(err))
    }
  }

  async function confirmRemove() {
    const m = toRemove
    if (!m) return
    try {
      await remove.mutateAsync(m.userId)
      toast.show(`${m.name} foi removido do espaço.`)
    } catch (err) {
      toast.show(friendlyError(err))
    } finally {
      setToRemove(null)
    }
  }

  const rows = members.data ?? []

  function roleSelect(m: Member) {
    const self = m.userId === user.id
    return (
      <select
        className={s.roleSel}
        aria-label={`Alterar perfil de ${m.name}, atual: ${ROLE_LABEL[m.role]}`}
        value={m.role}
        disabled={self || setRole.isPending}
        title={self ? 'Peça a outro administrador para alterar o seu perfil' : undefined}
        onChange={(e) => void changeRole(m, e.target.value as MemberRole)}
      >
        {ROLES.map((r) => (
          <option key={r} value={r}>
            {ROLE_LABEL[r]}
          </option>
        ))}
      </select>
    )
  }

  function status(m: Member) {
    return m.lastSeen ? (
      <StatusChip status="pago" label="Ativo" />
    ) : (
      <StatusChip status="a_pagar" label="Convidado" />
    )
  }

  function removeButton(m: Member) {
    const self = m.userId === user.id
    return (
      <IconButton
        label={`Remover ${m.name} do espaço`}
        disabled={self}
        title={self ? 'Você não pode remover a si mesmo' : 'Remover do espaço'}
        onClick={() => setToRemove(m)}
      >
        <UserMinus size={20} aria-hidden="true" />
      </IconButton>
    )
  }

  return (
    <>
      <PageHeader
        title="Equipe"
        subtitle="Quem participa deste espaço e o que cada pessoa pode fazer aqui"
        actions={
          <Link to={`/e/${ws}/equipe/adicionar`} className={`${b.btn} ${b.primary}`}>
            <Plus size={16} aria-hidden="true" />
            Adicionar pessoa
          </Link>
        }
      />

      <div role="note" className={s.note}>
        <Info size={20} aria-hidden="true" />
        <span>
          Contas e senhas são criadas pelo proprietário no Supabase (Authentication › Users).
          Depois, use <strong>Adicionar pessoa</strong> para colocá-la neste espaço com um perfil. O
          perfil vale só aqui.{' '}
          <Link to={`/e/${ws}/equipe/adicionar`} style={{ fontWeight: 600 }}>
            Ver o passo a passo
          </Link>
        </span>
      </div>

      <div className={s.layout}>
        <section className={s.panel} aria-label="Membros da equipe">
          {members.isPending ? (
            <div
              style={{ padding: 24, display: 'grid', gap: 12 }}
              aria-busy="true"
              role="status"
              aria-label="Carregando"
            >
              <Skeleton height={56} />
              <Skeleton height={56} />
              <Skeleton height={56} />
            </div>
          ) : members.isError ? (
            <div style={{ padding: 24 }} role="alert">
              <p className={b.error}>{friendlyError(members.error)}</p>
              <Button variant="secondary" onClick={() => void members.refetch()}>
                Tentar de novo
              </Button>
            </div>
          ) : (
            <>
              <div
                className={s.tableWrap}
                tabIndex={0}
                role="region"
                aria-label="Tabela com rolagem horizontal"
              >
                <table className={s.table}>
                  <caption className="sr-only">Membros da equipe</caption>
                  <thead>
                    <tr>
                      <th scope="col">Pessoa</th>
                      <th scope="col">Perfil</th>
                      <th scope="col">Último acesso</th>
                      <th scope="col">Situação</th>
                      <th scope="col">
                        <span className="sr-only">Ações</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((m) => (
                      <tr key={m.userId}>
                        <td>
                          <div className={s.person}>
                            <span className={s.avatar} aria-hidden="true">
                              <Picture path={m.avatarPath} initials={workspaceInitials(m.name)} />
                            </span>
                            <div style={{ minWidth: 0 }}>
                              <div className={s.name}>{m.name}</div>
                              <div className={s.mail}>
                                {m.email}
                                {m.isOwner ? ' · proprietário' : ''}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td>{roleSelect(m)}</td>
                        <td className={s.dim}>{formatLastSeen(m.lastSeen)}</td>
                        <td>{status(m)}</td>
                        <td>{removeButton(m)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className={s.cards} role="list" aria-label="Membros da equipe">
                {rows.map((m) => (
                  <article key={m.userId} role="listitem" className={s.card}>
                    <div className={s.person}>
                      <span className={s.avatar} aria-hidden="true">
                        <Picture path={m.avatarPath} initials={workspaceInitials(m.name)} />
                      </span>
                      <div style={{ minWidth: 0 }}>
                        <div className={s.name}>{m.name}</div>
                        <div className={s.mail}>
                          {m.email}
                          {m.isOwner ? ' · proprietário' : ''}
                        </div>
                      </div>
                    </div>
                    <div className={s.cardRow}>
                      {roleSelect(m)}
                      {status(m)}
                    </div>
                    <div className={s.cardRow}>
                      <span className={s.dim}>{formatLastSeen(m.lastSeen)}</span>
                      {removeButton(m)}
                    </div>
                  </article>
                ))}
              </div>
            </>
          )}
        </section>

        <aside className={s.side} aria-labelledby="roles-title">
          <h2 id="roles-title" className={s.h2}>
            O que cada perfil pode
          </h2>
          {ROLE_HELP.map((r) => (
            <div key={r.role} className={s.roleHelp}>
              <span className={s.roleName}>{r.name}</span>
              <span className={s.roleText}>{r.text}</span>
            </div>
          ))}
        </aside>
      </div>

      <Dialog
        open={toRemove !== null}
        title={`Remover ${toRemove?.name ?? ''} do espaço?`}
        onClose={() => setToRemove(null)}
        onConfirm={() => void confirmRemove()}
        confirmLabel="Remover"
        danger
        loading={remove.isPending}
      >
        A pessoa deixa de ver os dados de {current.name}. A conta dela continua existindo e os
        lançamentos que ela criou ficam como estão. Você pode adicioná-la de novo depois.
      </Dialog>

      {mode === 'add' && (
        <AddMemberDrawer
          ws={ws}
          wsName={current.name}
          onClose={() => navigate(`/e/${ws}/equipe`)}
        />
      )}
    </>
  )
}
