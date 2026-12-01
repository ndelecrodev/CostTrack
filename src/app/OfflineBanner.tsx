import { useSyncExternalStore } from 'react'
import { WifiOff } from 'lucide-react'
import { Button } from '@/components/Button'

function subscribe(cb: () => void): () => void {
  window.addEventListener('online', cb)
  window.addEventListener('offline', cb)
  return () => {
    window.removeEventListener('online', cb)
    window.removeEventListener('offline', cb)
  }
}

export function useOnline(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => navigator.onLine,
    () => true,
  )
}

/** Shown while the browser reports no connection. */
export function OfflineBanner() {
  const online = useOnline()
  if (online) return null
  return (
    <div
      role="alert"
      style={{
        display: 'flex',
        flexWrap: 'wrap',
        gap: 12,
        alignItems: 'center',
        padding: '12px 16px',
        borderRadius: 10,
        background: 'var(--warn-bg)',
        border: '1px solid var(--warn-border)',
        color: 'var(--warn)',
      }}
    >
      <WifiOff size={20} aria-hidden="true" />
      <span style={{ flex: '1 1 280px' }}>
        <strong>Sem conexão.</strong> Suas alterações não foram salvas. Vamos tentar de novo quando
        a internet voltar.
      </span>
      <Button variant="secondary" onClick={() => window.location.reload()}>
        Tentar agora
      </Button>
    </div>
  )
}
