/** Six colors, all with at least 4.5:1 contrast against white. */
export const WORKSPACE_COLORS = [
  '#2547C0',
  '#6941C6',
  '#0B7A6E',
  '#B54708',
  '#C11574',
  '#4D7C0F',
] as const

/** Stable color from the workspace id, the same across the whole app. */
export function workspaceColor(id: string): string {
  let h = 0
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0
  return WORKSPACE_COLORS[h % WORKSPACE_COLORS.length] ?? WORKSPACE_COLORS[0]
}

/** Up to two initials, uppercased. */
export function workspaceInitials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean)
  if (words.length === 0) return '?'
  if (words.length === 1) return (words[0] ?? '').slice(0, 2).toUpperCase()
  return ((words[0]?.[0] ?? '') + (words[1]?.[0] ?? '')).toUpperCase()
}
