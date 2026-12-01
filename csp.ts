import type { Plugin } from 'vite'

/** Origin of the Supabase project, or the wildcard when the URL is missing or malformed. */
export function supabaseOrigin(url: string | undefined): string {
  try {
    return url ? new URL(url).origin : 'https://*.supabase.co'
  } catch {
    return 'https://*.supabase.co'
  }
}

/**
 * Content-Security-Policy for the production page. GitHub Pages cannot send headers, so it goes in a
 * <meta> tag (which cannot carry frame-ancestors). Styles keep 'unsafe-inline' because React sets
 * style attributes; scripts allow only our own files (the theme script is a separate file).
 */
export function buildCsp(supabaseUrl: string | undefined): string {
  const api = supabaseOrigin(supabaseUrl)
  return [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline'",
    `img-src 'self' data: blob: ${api}`,
    "font-src 'self'",
    `connect-src 'self' ${api}`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join('; ')
}

/** Adds the CSP meta tag to index.html in production builds only (dev needs inline HMR scripts). */
export function cspPlugin(supabaseUrl: string | undefined): Plugin {
  return {
    name: 'costtrack-csp',
    apply: 'build',
    transformIndexHtml(html) {
      const tag = `<meta http-equiv="Content-Security-Policy" content="${buildCsp(supabaseUrl)}" />`
      return html.replace('<meta charset="UTF-8" />', `<meta charset="UTF-8" />\n    ${tag}`)
    },
  }
}
