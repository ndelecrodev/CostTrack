import { useId, useRef, useState } from 'react'
import { Download, FileText, X } from 'lucide-react'
import { Button, IconButton } from '@/components/Button'
import { Dialog } from '@/components/Dialog'
import { Skeleton } from '@/components/Skeleton'
import { useToast } from '@/components/Toast'
import { useModal } from '@/components/useModal'
import b from '@/components/ui.module.css'
import { friendlyError } from '@/lib/errors'
import { formatBRL } from '@/lib/money'
import { useExpense, useReceiptUrl, useRemoveReceipt, useSaveReceipt } from './hooks'
import { canEdit } from './permissions'
import { RECEIPT_ACCEPT, fileNameFromPath, isImagePath, validateReceipt } from './receipt'
import s from './expenses.module.css'

interface Props {
  ws: string
  expenseId: string
  actor: { role: 'admin' | 'gestor' | 'leitor'; userId: string; archived: boolean }
  onClose: () => void
}

export function ReceiptDialog({ ws, expenseId, actor, onClose }: Props) {
  const toast = useToast()
  const titleId = useId()
  const fileId = useId()
  const fileRef = useRef<HTMLInputElement>(null)
  const containerRef = useModal(true, onClose)
  const expense = useExpense(ws, expenseId)
  const row = expense.data ?? null
  const path = row?.receipt_path ?? null
  const url = useReceiptUrl(ws, path)
  const save = useSaveReceipt(ws)
  const remove = useRemoveReceipt(ws)
  const [confirmRemove, setConfirmRemove] = useState(false)
  const [error, setError] = useState('')
  const mayEdit = row !== null && canEdit(actor, row.created_by)

  async function onPick(file: File | null) {
    if (!file) return
    const problem = validateReceipt(file)
    if (problem) {
      setError(problem)
      return
    }
    setError('')
    try {
      await save.mutateAsync({ expenseId, file, previousPath: path })
      toast.show(path ? 'Comprovante substituído.' : 'Comprovante anexado.')
    } catch (err) {
      setError(friendlyError(err))
    }
  }

  async function doRemove() {
    if (!path) return
    try {
      await remove.mutateAsync({ expenseId, path })
      setConfirmRemove(false)
      toast.show('Comprovante removido.')
    } catch (err) {
      setConfirmRemove(false)
      setError(friendlyError(err))
    }
  }

  return (
    <div className={b.overlay} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div
        ref={containerRef}
        className={b.dialog}
        style={{ maxWidth: 760 }}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12 }}>
          <div style={{ minWidth: 0 }}>
            <h2 id={titleId} className={b.dialogTitle}>
              Comprovante
            </h2>
            {path && (
              <p className={b.help} style={{ overflowWrap: 'anywhere' }}>
                {fileNameFromPath(path)}
              </p>
            )}
          </div>
          <IconButton label="Fechar" onClick={onClose}>
            <X size={20} aria-hidden="true" />
          </IconButton>
        </div>

        {expense.isPending ? (
          <Skeleton height={240} />
        ) : row === null ? (
          <p role="alert" className={b.error}>
            Lançamento não encontrado. Ele pode ter sido excluído.
          </p>
        ) : (
          <div className={s.receiptBody}>
            <div className={s.preview}>
              {!path ? (
                <p className={b.dialogBody}>Este lançamento ainda não tem comprovante.</p>
              ) : url.isPending ? (
                <Skeleton height={200} />
              ) : url.isError || !url.data ? (
                <p role="alert" className={b.error}>
                  Não foi possível abrir o comprovante agora. Tente de novo.
                </p>
              ) : isImagePath(path) ? (
                <img src={url.data} alt={`Comprovante de ${row.description}`} />
              ) : (
                <div style={{ textAlign: 'center' }}>
                  <FileText size={40} aria-hidden="true" color="var(--primary-text)" />
                  <p className={b.dialogBody}>Arquivo PDF. Use “Baixar” para abrir.</p>
                </div>
              )}
            </div>

            <dl className={s.detail}>
              <div>
                <dt>Lançamento</dt>
                <dd>{row.description}</dd>
              </div>
              <div>
                <dt>Valor lançado</dt>
                <dd>{formatBRL(row.amount_brl)}</dd>
              </div>
              <div>
                <dt>Guardado em</dt>
                <dd>Armazenamento privado</dd>
              </div>
              {path && (
                <div>
                  <dt>Link de download</dt>
                  <dd>Expira em 1 hora</dd>
                </div>
              )}
            </dl>

            {error && (
              <p role="alert" className={b.error}>
                {error}
              </p>
            )}

            <div className={s.receiptFoot}>
              <span>
                {mayEdit && path && (
                  <Button
                    variant="secondary"
                    className={s.dangerBtn}
                    onClick={() => setConfirmRemove(true)}
                  >
                    Remover arquivo…
                  </Button>
                )}
              </span>
              <span style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>
                {mayEdit && (
                  <>
                    <Button
                      variant="secondary"
                      loading={save.isPending}
                      onClick={() => fileRef.current?.click()}
                    >
                      {path ? 'Substituir' : 'Anexar'}
                    </Button>
                    <input
                      id={fileId}
                      ref={fileRef}
                      type="file"
                      className={s.fileInput}
                      accept={RECEIPT_ACCEPT}
                      tabIndex={-1}
                      onChange={(e) => {
                        void onPick(e.target.files?.[0] ?? null)
                        e.target.value = ''
                      }}
                    />
                  </>
                )}
                {path && url.data && (
                  <a
                    href={url.data}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`${b.btn} ${b.primary}`}
                  >
                    <Download size={16} aria-hidden="true" />
                    Baixar
                  </a>
                )}
              </span>
            </div>
          </div>
        )}
      </div>

      <Dialog
        open={confirmRemove}
        title="Remover o comprovante?"
        onClose={() => setConfirmRemove(false)}
        onConfirm={() => void doRemove()}
        confirmLabel="Remover"
        danger
        loading={remove.isPending}
      >
        O arquivo é apagado do armazenamento e não dá para desfazer. Você pode anexar outro depois.
      </Dialog>
    </div>
  )
}
