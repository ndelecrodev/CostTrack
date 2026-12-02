import { useState, type FormEvent } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Button } from '@/components/Button'
import { Dialog } from '@/components/Dialog'
import { Field } from '@/components/Field'
import { ImageField } from '@/components/ImageField'
import { Picture } from '@/components/Picture'
import { useToast } from '@/components/Toast'
import b from '@/components/ui.module.css'
import { clearWorkspaceLogo, setWorkspaceLogo } from '@/features/images/api'
import { workspaceColor, workspaceInitials } from '@/features/workspaces/avatar'
import { friendlyError } from '@/lib/errors'
import type { Space } from '@/features/workspaces/api'
import { useAccount, useSetArchived } from '@/features/workspaces/hooks'
import s from './settings.module.css'

function SpaceForm({ space }: { space: Space }) {
  const save = useSetArchived()
  const toast = useToast()
  const qc = useQueryClient()
  const [name, setName] = useState(space.name)
  const [description, setDescription] = useState(space.description ?? '')
  const [error, setError] = useState('')
  const [confirm, setConfirm] = useState(false)
  const changed = name.trim() !== space.name || description.trim() !== (space.description ?? '')

  async function update(archived: boolean, okMessage: string) {
    try {
      await save.mutateAsync({
        id: space.id,
        name: name.trim(),
        description: description.trim() === '' ? null : description.trim(),
        archived,
      })
      toast.show(okMessage)
    } catch (err) {
      toast.show(friendlyError(err))
    } finally {
      setConfirm(false)
    }
  }

  function submit(e: FormEvent) {
    e.preventDefault()
    const n = name.trim()
    if (n.length < 1 || n.length > 80) {
      setError('Use de 1 a 80 caracteres.')
      return
    }
    if (description.length > 300) {
      setError('A descrição pode ter até 300 caracteres.')
      return
    }
    setError('')
    void update(space.archived, 'Espaço atualizado.')
  }

  const refreshAccount = () => qc.invalidateQueries({ queryKey: ['account'] })

  return (
    <>
      <div className={s.panelBody}>
        <ImageField
          title="Logo do espaço"
          help="Aparece no menu, no seletor de espaço e no Portfólio. PNG, JPG ou WebP; ela é recortada em quadrado."
          hasImage={Boolean(space.logo_path)}
          frameColor={workspaceColor(space.id)}
          preview={<Picture path={space.logo_path} initials={workspaceInitials(space.name)} />}
          onUpload={async (image) => {
            await setWorkspaceLogo(space.id, image, space.logo_path)
            await refreshAccount()
            toast.show('Logo atualizada.')
          }}
          onRemove={async () => {
            await clearWorkspaceLogo(space.id, space.logo_path)
            await refreshAccount()
            toast.show('Logo removida.')
          }}
        />
      </div>
      <form className={s.panelBody} onSubmit={submit} noValidate>
        <Field
          label="Nome do espaço"
          value={name}
          maxLength={80}
          error={error}
          onChange={(e) => setName(e.target.value)}
        />
        <Field
          label="Descrição"
          value={description}
          maxLength={300}
          onChange={(e) => setDescription(e.target.value)}
        />
        <div className={s.foot}>
          <Button type="submit" loading={save.isPending} disabled={!changed}>
            Salvar
          </Button>
        </div>
      </form>
      <div className={s.danger}>
        <h2 className={s.h2}>{space.archived ? 'Espaço arquivado' : 'Arquivar espaço'}</h2>
        <p className={s.ruleHelp}>
          {space.archived
            ? 'Reative para voltar a criar lançamentos e a incluir este espaço no portfólio.'
            : 'Arquivar bloqueia novos lançamentos e tira o espaço do portfólio. Os dados são mantidos e você pode reativar quando quiser.'}
        </p>
        <div>
          <Button
            variant={space.archived ? 'secondary' : 'danger'}
            onClick={() =>
              space.archived ? void update(false, 'Espaço reativado.') : setConfirm(true)
            }
          >
            {space.archived ? 'Reativar espaço' : 'Arquivar espaço'}
          </Button>
        </div>
      </div>
      <Dialog
        open={confirm}
        title={`Arquivar ${space.name}?`}
        onClose={() => setConfirm(false)}
        onConfirm={() => void update(true, 'Espaço arquivado.')}
        confirmLabel="Arquivar"
        danger
        loading={save.isPending}
      >
        Ninguém poderá criar lançamentos aqui e o espaço sai do portfólio. Nada é apagado.
      </Dialog>
    </>
  )
}

export function SpaceTab({ ws }: { ws: string }) {
  const account = useAccount()
  const space = account.data?.spaces.find((x) => x.id === ws)
  return (
    <section className={s.panel} aria-label="Espaço">
      {account.isError ? (
        <p className={b.error} role="alert" style={{ padding: 24 }}>
          {friendlyError(account.error)}
        </p>
      ) : !space ? (
        <p className={s.note} role="status">
          Carregando…
        </p>
      ) : (
        <SpaceForm key={`${space.id}-${space.name}-${String(space.archived)}`} space={space} />
      )}
    </section>
  )
}
