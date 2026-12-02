import { useEffect, useRef } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { PRODUCT_NAME } from '@/config'
import { isTyping } from '@/lib/dom'

/**
 * Pages that are only a drawer over another page keep the same key, so opening a form does not
 * throw the person back to the top of the list behind it.
 */
export function scrollKey(pathname: string): string {
  return pathname
    .replace(/\/lancamentos\/[^/]+(\/comprovante)?$/, '/lancamentos')
    .replace(/\/(novo|editar|adicionar)$/, '')
}

/** The browser tab always names the current screen ("Lançamentos · CostTrack"). */
export function documentTitle(heading: string | null | undefined): string {
  const h = heading?.trim()
  return h ? `${h} · ${PRODUCT_NAME}` : PRODUCT_NAME
}

/** Keeps the tab title in step with the screen and starts each new screen at the top. */
export function RouteEffects() {
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const lastKey = useRef<string | null>(null)

  // "?" opens the help from anywhere, unless the person is typing.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== '?' || e.ctrlKey || e.metaKey || e.altKey || isTyping(e.target)) return
      e.preventDefault()
      navigate('/ajuda')
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [navigate])

  useEffect(() => {
    const key = scrollKey(pathname)
    if (lastKey.current !== null && lastKey.current !== key) window.scrollTo(0, 0)
    lastKey.current = key
  }, [pathname])

  useEffect(() => {
    let frame = 0
    const update = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        document.title = documentTitle(document.querySelector('h1')?.textContent)
      })
    }
    update()
    const observer = new MutationObserver(update)
    observer.observe(document.body, { childList: true, subtree: true, characterData: true })
    return () => {
      cancelAnimationFrame(frame)
      observer.disconnect()
    }
  }, [])

  return null
}
