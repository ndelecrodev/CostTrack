import { Link } from 'react-router-dom'
import { formatLastSeen } from '@/features/team/labels'
import { useRecentActivity } from './hooks'
import s from './settings.module.css'

export function RecentActivity({ ws }: { ws: string }) {
  const q = useRecentActivity(ws)
  const rows = q.data?.rows ?? []
  return (
    <aside className={s.side} aria-labelledby="recent-title">
      <h2 id="recent-title" className={s.h2}>
        Atividade recente
      </h2>
      {q.isPending ? (
        <p className={s.dim}>Carregando…</p>
      ) : q.isError ? (
        <p className={s.dim}>Não foi possível carregar a atividade.</p>
      ) : rows.length === 0 ? (
        <p className={s.dim}>Nada registrado ainda.</p>
      ) : (
        rows.map((r) => (
          <div key={r.id} className={s.event}>
            <span>
              <strong>{r.actor_name}</strong> {r.action.toLowerCase()} · {r.summary}
            </span>
            <span className={s.eventWhen}>{formatLastSeen(r.at)}</span>
          </div>
        ))
      )}
      <Link to={`/e/${ws}/atividade`} className="tapLink" style={{ fontWeight: 600 }}>
        Ver registro completo
      </Link>
    </aside>
  )
}
