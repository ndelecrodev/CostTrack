/** "1 ativo" / "2 ativos": picks the singular only for exactly one. */
export function plural(n: number, one: string, many: string): string {
  return n === 1 ? one : many
}

/** "1 lançamento" / "12 lançamentos" */
export function count(n: number, one: string, many: string): string {
  return `${n.toLocaleString('pt-BR')} ${plural(n, one, many)}`
}
