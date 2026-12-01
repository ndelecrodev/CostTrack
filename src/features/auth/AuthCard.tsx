import type { ReactNode } from 'react'
import { PRODUCT_NAME } from '@/config'
import { BrandMark } from '@/components/BrandMark'
import s from './auth.module.css'

/** Centered card used by recovery and password screens. */
export function AuthCard({ children }: { children: ReactNode }) {
  return (
    <main className={s.center}>
      <div className={s.card}>
        <div className={s.cardBrand}>
          <span className={s.cardBrandMark} aria-hidden="true">
            <BrandMark size={24} />
          </span>
          {PRODUCT_NAME}
        </div>
        {children}
      </div>
    </main>
  )
}
