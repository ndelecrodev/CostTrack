import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { HashRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import '@fontsource-variable/inter'
import './styles/tokens.css'
import './styles/base.css'
import { ToastProvider } from '@/components/Toast'
import { watchSystemTheme } from '@/lib/theme'
import { AuthProvider } from '@/features/auth/AuthProvider'
import { ErrorBoundary } from './app/ErrorBoundary'
import { AppRoutes } from './app/router'

const queryClient = new QueryClient({
  defaultOptions: {
    // One quick retry, then say what happened: a long wait on a skeleton looks like a frozen screen.
    queries: { retry: 1, retryDelay: 700, refetchOnWindowFocus: false, staleTime: 30_000 },
  },
})

watchSystemTheme()

const root = document.getElementById('root')
if (!root) throw new Error('Root element not found')

createRoot(root).render(
  <StrictMode>
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <ToastProvider>
          <AuthProvider>
            <HashRouter>
              <AppRoutes />
            </HashRouter>
          </AuthProvider>
        </ToastProvider>
      </QueryClientProvider>
    </ErrorBoundary>
  </StrictMode>,
)
