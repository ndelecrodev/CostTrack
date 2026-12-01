import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Icon } from '@/components/Icon'
import b from '@/components/ui.module.css'

interface ErrorCardProps {
  tone: 'warn' | 'err'
  icon: string
  title: string
  text: string
  meta?: string
  actions: ReactNode
}

function ErrorCard({ tone, icon, title, text, meta, actions }: ErrorCardProps) {
  const color = tone === 'err' ? 'var(--err)' : 'var(--warn)'
  const bg = tone === 'err' ? 'var(--err-bg)' : 'var(--warn-bg)'
  return (
    <section
      role="alert"
      style={{
        maxWidth: 560,
        margin: '48px auto',
        padding: 32,
        display: 'flex',
        flexDirection: 'column',
        gap: 16,
        alignItems: 'flex-start',
        background: 'var(--surface)',
        border: '1px solid var(--line)',
        borderRadius: 12,
        boxShadow: 'var(--shadow)',
      }}
    >
      <span
        aria-hidden="true"
        style={{
          width: 48,
          height: 48,
          borderRadius: 24,
          background: bg,
          color,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Icon path={icon} size={24} />
      </span>
      <div>
        <h1 style={{ fontSize: 20, lineHeight: '28px', fontWeight: 600 }}>{title}</h1>
        <p style={{ marginTop: 6, lineHeight: '21px', color: 'var(--text-2)' }}>{text}</p>
        {meta && <p style={{ marginTop: 10, fontSize: 12, color: 'var(--text-3)' }}>{meta}</p>}
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>{actions}</div>
    </section>
  )
}

const linkBtn = (primary: boolean) => `${b.btn} ${primary ? b.primary : b.secondary}`

export function NotFoundScreen({ home = '/' }: { home?: string }) {
  return (
    <ErrorCard
      tone="warn"
      icon="M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16 M21 21l-4.3-4.3 M8.5 8.5l5 5 M13.5 8.5l-5 5"
      title="Página não encontrada"
      text="O endereço não existe ou o item foi excluído. Se você chegou por um link antigo, volte para a visão geral."
      meta="Erro 404"
      actions={
        <>
          <Link to={home} className={linkBtn(true)}>
            Ir para a visão geral
          </Link>
          <Link to="/espacos" className={linkBtn(false)}>
            Ver meus espaços
          </Link>
        </>
      }
    />
  )
}

export function ForbiddenScreen({ roleLabel, home = '/' }: { roleLabel?: string; home?: string }) {
  return (
    <ErrorCard
      tone="warn"
      icon="M12 15v2 M6 10V8a6 6 0 0 1 12 0v2 M5 10h14v11H5z"
      title="Você não tem permissão"
      text={`Seu perfil${roleLabel ? ` (${roleLabel})` : ''} não permite acessar esta página. Para criar ou aprovar custos, peça acesso a um administrador.`}
      meta={roleLabel ? `Erro 403 · perfil atual: ${roleLabel}` : 'Erro 403'}
      actions={
        <>
          <Link to={home} className={linkBtn(true)}>
            Voltar para a visão geral
          </Link>
          <Link to="/perfil" className={linkBtn(false)}>
            Ver meu perfil
          </Link>
        </>
      }
    />
  )
}

export function SessionExpiredScreen() {
  return (
    <ErrorCard
      tone="warn"
      icon="M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20 M12 6v6l4 2"
      title="Sua sessão expirou"
      text="Por segurança, você sai do app depois de 8 horas sem uso. O que você estava fazendo foi guardado como rascunho."
      meta="Seu rascunho de “Novo lançamento” continua salvo neste navegador."
      actions={
        <Link to="/entrar" className={linkBtn(true)}>
          Entrar de novo
        </Link>
      }
    />
  )
}

export function ConfigErrorScreen() {
  return (
    <ErrorCard
      tone="err"
      icon="M12 9v4 M12 17h.01 M10.3 3.9L1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"
      title="Configuração incompleta"
      text="O endereço e a chave do banco de dados não foram informados neste ambiente. Avise quem administra o sistema."
      meta="Variáveis VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY"
      actions={null}
    />
  )
}

export function UnexpectedErrorScreen({ code, onRetry }: { code: string; onRetry: () => void }) {
  const when = new Date().toLocaleString('pt-BR')
  return (
    <ErrorCard
      tone="err"
      icon="M12 9v4 M12 17h.01 M10.3 3.9L1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"
      title="Algo deu errado do nosso lado"
      text="Não conseguimos carregar os dados agora. Nada foi perdido. Tente de novo; se continuar, envie o código abaixo ao administrador."
      meta={`Código de referência: ${code} · ${when}`}
      actions={
        <button type="button" className={linkBtn(true)} onClick={onRetry}>
          Tentar de novo
        </button>
      }
    />
  )
}
