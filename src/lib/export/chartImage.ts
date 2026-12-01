export interface ChartPoint {
  label: string
  realizado: number
  aPagar: number
}

function niceMax(max: number): number {
  if (!(max > 0)) return 4
  const pow = 10 ** Math.floor(Math.log10(max))
  const unit = [1, 2, 2.5, 5, 10].find((m) => m * pow >= max) ?? 10
  return unit * pow
}

function axisLabel(n: number): string {
  if (n === 0) return '0'
  const t = (v: number) => String(Number(v.toFixed(1))).replace('.', ',')
  if (n >= 1_000_000) return `${t(n / 1_000_000)} mi`
  if (n >= 1_000) return `${t(n / 1_000)} mil`
  return t(n)
}

/**
 * Draws the monthly chart (realized + payable stacked) on a canvas and returns it as base64 PNG
 * (no data: prefix). ExcelJS cannot create native charts, so the sheet embeds this image.
 * Returns null when there is no canvas (tests) or no data.
 */
export function renderMonthlyChartPng(points: ChartPoint[]): string | null {
  if (points.length === 0 || typeof document === 'undefined') return null
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d')
  if (!ctx) return null

  const W = 1280
  const H = 600
  canvas.width = W
  canvas.height = H
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, W, H)

  const left = 110
  const right = 30
  const top = 30
  const base = H - 90
  const max = niceMax(Math.max(...points.map((p) => p.realizado + p.aPagar)))
  const y = (v: number) => base - (v / max) * (base - top)

  ctx.font = '22px Calibri, Arial, sans-serif'
  ctx.textAlign = 'right'
  ctx.fillStyle = '#667085'
  ctx.strokeStyle = '#E4E7EC'
  ctx.lineWidth = 2
  for (let i = 0; i <= 4; i++) {
    const v = (max / 4) * i
    ctx.beginPath()
    ctx.moveTo(left, y(v))
    ctx.lineTo(W - right, y(v))
    ctx.stroke()
    ctx.fillText(axisLabel(v), left - 14, y(v) + 8)
  }

  const slot = (W - left - right) / points.length
  const barW = Math.min(110, slot * 0.6)
  ctx.textAlign = 'center'
  points.forEach((p, i) => {
    const x = left + slot * i + (slot - barW) / 2
    ctx.fillStyle = '#2547C0'
    ctx.fillRect(x, y(p.realizado), barW, base - y(p.realizado))
    if (p.aPagar > 0) {
      ctx.fillStyle = '#C7D2FE'
      ctx.fillRect(x, y(p.realizado + p.aPagar), barW, y(p.realizado) - y(p.realizado + p.aPagar))
    }
    ctx.fillStyle = '#475467'
    ctx.fillText(p.label, x + barW / 2, base + 40)
  })

  ctx.textAlign = 'left'
  ctx.fillStyle = '#2547C0'
  ctx.fillRect(left, H - 34, 22, 22)
  ctx.fillStyle = '#344054'
  ctx.fillText('Realizado', left + 32, H - 16)
  ctx.fillStyle = '#C7D2FE'
  ctx.fillRect(left + 190, H - 34, 22, 22)
  ctx.fillStyle = '#344054'
  ctx.fillText('A pagar', left + 222, H - 16)

  const url = canvas.toDataURL('image/png')
  return url.startsWith('data:image/png;base64,')
    ? url.slice('data:image/png;base64,'.length)
    : null
}
