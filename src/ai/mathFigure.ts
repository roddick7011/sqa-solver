// 數學五類圖形結構化資料
// 實驗版：幾何圖、函數圖、數線、座標圖、表格
// AI 只回傳可驗證的結構化描述，前端用 SVG / HTML 重畫，不直接相信 AI 產生的任意原始 SVG

export type MathFigureType =
  | 'geometry'
  | 'function'
  | 'number_line'
  | 'coordinate_plane'
  | 'table'
  | 'none'

export type FigurePoint = [number, number]

export interface GeometryFigure {
  type: 'geometry'
  title?: string
  points: Record<string, FigurePoint>
  segments?: Array<{
    from: string
    to: string
    label?: string
    dashed?: boolean
  }>
  angles?: Array<{
    vertex: string
    from: string
    to: string
    label?: string
    right?: boolean
  }>
  marks?: Array<{
    at: string
    label?: string
  }>
  labels?: Array<{
    at: string
    text: string
  }>
  caption?: string
}

export interface FunctionCurve {
  expression: string
  color?: string
  dashed?: boolean
  sampling?: {
    min_x?: number
    max_x?: number
  }
}

export interface FunctionFigure {
  type: 'function'
  title?: string
  x_min?: number
  x_max?: number
  y_min?: number
  y_max?: number
  curves: FunctionCurve[]
  points?: Array<{
    x: number
    y: number
    label?: string
  }>
  caption?: string
}

export interface NumberLineFigure {
  type: 'number_line'
  title?: string
  min: number
  max: number
  step?: number
  unit?: string
  points?: Array<{
    value: number
    label?: string
    open?: boolean
  }>
  intervals?: Array<{
    from: number
    to: number
    from_open?: boolean
    to_open?: boolean
    label?: string
  }>
  caption?: string
}

export interface CoordinatePlanePoint {
  x: number
  y: number
  label?: string
}

export interface CoordinatePlaneFigure {
  type: 'coordinate_plane'
  title?: string
  x_min: number
  x_max: number
  y_min: number
  y_max: number
  step?: number
  lines?: Array<{
    points: FigurePoint[] | Array<{ x: number; y: number }>
    color?: string
    dashed?: boolean
  }>
  polygons?: Array<{
    points: FigurePoint[] | Array<{ x: number; y: number }>
    color?: string
  }>
  points?: CoordinatePlanePoint[]
  circles?: Array<{
    center: FigurePoint | { x: number; y: number }
    radius: number
    color?: string
  }>
  caption?: string
}

export interface TableFigure {
  type: 'table'
  title?: string
  headers: string[]
  rows: string[][]
  caption?: string
}

export interface NoneFigure {
  type: 'none'
  reason?: string
}

export type MathFigure =
  | GeometryFigure
  | FunctionFigure
  | NumberLineFigure
  | CoordinatePlaneFigure
  | TableFigure
  | NoneFigure

const MAX_TEXT = 160

function text(value: unknown, fallback = ''): string {
  if (value == null) return fallback
  return String(value).slice(0, MAX_TEXT)
}

function finite(value: unknown, fallback = 0): number {
  const n = Number(value)
  return Number.isFinite(n) ? Math.max(-1e6, Math.min(1e6, n)) : fallback
}

function pointPairs(value: unknown): FigurePoint[] {
  if (!Array.isArray(value)) return []
  return value
    .map(p => {
      if (Array.isArray(p) && p.length >= 2) return [finite(p[0]), finite(p[1])] as FigurePoint
      if (p && typeof p === 'object') {
        const q = p as { x?: unknown; y?: unknown }
        return [finite(q.x), finite(q.y)] as FigurePoint
      }
      return null
    })
    .filter((p): p is FigurePoint => p !== null)
}

function stripHtml(value: string): string {
  return value.replace(/<[^>]*>/g, '').trim().slice(0, MAX_TEXT)
}

/** 把 AI 回傳的圖形 JSON 正規化成可渲染的安全資料；失敗回傳 null，讓 UI 退回淡化圖 */
export function normalizeMathFigure(raw: unknown): MathFigure | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Record<string, any>
  const type = text(r.type || r.kind || r.figure_type || r.figureType).toLowerCase()

  if (type === 'none') {
    return { type: 'none', reason: text(r.reason) }
  }

  if (type === 'table') {
    const rawHeaders = Array.isArray(r.headers) ? r.headers : []
    const rawRows = Array.isArray(r.rows) ? r.rows : []
    const headers = rawHeaders.map((h: unknown) => stripHtml(text(h))).slice(0, 12)
    const rows = rawRows
      .filter((row: unknown) => Array.isArray(row))
      .map((row: unknown[]) => row.slice(0, 12).map(cell => stripHtml(text(cell))))
      .filter((row: string[]) => row.length > 0)
      .slice(0, 30)
    if (headers.length === 0 && rows.length === 0) return null
    const width = Math.max(headers.length, ...rows.map(row => row.length), 1)
    if (headers.length > 0) {
      while (headers.length < width) headers.push('')
    }
    return {
      type: 'table',
      title: text(r.title),
      headers: headers.length ? headers : Array.from({ length: width }, () => ''),
      rows: rows.map(row => {
        while (row.length < width) row.push('')
        return row
      }),
      caption: text(r.caption),
    }
  }

  if (type === 'number_line') {
    const min = finite(r.min, 0)
    const max = finite(r.max, 10)
    const lo = Math.min(min, max)
    const hi = Math.max(min, max)
    const span = hi - lo || 1
    const points = Array.isArray(r.points)
      ? r.points
          .map((p: any) => ({
            value: finite(p?.value, lo),
            label: text(p?.label),
            open: Boolean(p?.open),
          }))
          .slice(0, 60)
      : undefined
    const intervals = Array.isArray(r.intervals)
      ? r.intervals
          .map((p: any) => ({
            from: finite(p?.from, lo),
            to: finite(p?.to, hi),
            from_open: Boolean(p?.from_open),
            to_open: Boolean(p?.to_open),
            label: text(p?.label),
          }))
          .slice(0, 20)
      : undefined
    return {
      type: 'number_line',
      title: text(r.title),
      min: lo,
      max: hi,
      step: finite(r.step, span > 20 ? Math.ceil(span / 10) : 1) || 1,
      unit: text(r.unit),
      points,
      intervals,
      caption: text(r.caption),
    }
  }

  if (type === 'function') {
    const curves = Array.isArray(r.curves)
      ? r.curves
          .map((c: any) => ({
            expression: text(c?.expression).replace(/^y\s*=\s*/i, ''),
            color: text(c?.color),
            dashed: Boolean(c?.dashed),
            sampling: c?.sampling && typeof c.sampling === 'object'
              ? {
                  min_x: finite(c.sampling.min_x, -10),
                  max_x: finite(c.sampling.max_x, 10),
                }
              : undefined,
          }))
          .filter((c: any) => c.expression)
          .slice(0, 6)
      : []
    if (curves.length === 0) return null
    const xMin = finite(r.x_min ?? r.xMin, -10)
    const xMax = finite(r.x_max ?? r.xMax, 10)
    const yMin = finite(r.y_min ?? r.yMin, -10)
    const yMax = finite(r.y_max ?? r.yMax, 10)
    return {
      type: 'function',
      title: text(r.title),
      x_min: Math.min(xMin, xMax),
      x_max: Math.max(xMin, xMax),
      y_min: Math.min(yMin, yMax),
      y_max: Math.max(yMin, yMax),
      curves,
      points: Array.isArray(r.points)
        ? r.points
            .map((p: any) => ({ x: finite(p?.x), y: finite(p?.y), label: text(p?.label) }))
            .slice(0, 20)
        : undefined,
      caption: text(r.caption),
    }
  }

  if (type === 'coordinate_plane') {
    const xMin = finite(r.x_min ?? r.xMin, -10)
    const xMax = finite(r.x_max ?? r.xMax, 10)
    const yMin = finite(r.y_min ?? r.yMin, -10)
    const yMax = finite(r.y_max ?? r.yMax, 10)
    const lines = Array.isArray(r.lines)
      ? r.lines
          .map((line: any) => ({
            points: pointPairs(line?.points),
            color: text(line?.color),
            dashed: Boolean(line?.dashed),
          }))
          .filter((line: any) => line.points.length >= 2)
          .slice(0, 20)
      : undefined
    const polygons = Array.isArray(r.polygons)
      ? r.polygons
          .map((poly: any) => ({
            points: pointPairs(poly?.points),
            color: text(poly?.color),
          }))
          .filter((poly: any) => poly.points.length >= 3)
          .slice(0, 10)
      : undefined
    const circles = Array.isArray(r.circles)
      ? r.circles
          .map((circle: any) => {
            const center = Array.isArray(circle?.center)
              ? [finite(circle.center[0]), finite(circle.center[1])] as FigurePoint
              : [finite(circle?.center?.x), finite(circle?.center?.y)] as FigurePoint
            return { center, radius: Math.abs(finite(circle?.radius, 1)), color: text(circle?.color) }
          })
          .slice(0, 10)
      : undefined
    const points = Array.isArray(r.points)
      ? r.points
          .map((p: any) => ({ x: finite(p?.x), y: finite(p?.y), label: text(p?.label) }))
          .slice(0, 30)
      : undefined
    return {
      type: 'coordinate_plane',
      title: text(r.title),
      x_min: Math.min(xMin, xMax),
      x_max: Math.max(xMin, xMax),
      y_min: Math.min(yMin, yMax),
      y_max: Math.max(yMin, yMax),
      step: finite(r.step, 1) || 1,
      lines,
      polygons,
      points,
      circles,
      caption: text(r.caption),
    }
  }

  if (type === 'geometry') {
    const rawPoints = r.points && typeof r.points === 'object' ? r.points : {}
    const points: Record<string, FigurePoint> = {}
    for (const [name, value] of Object.entries(rawPoints).slice(0, 24)) {
      if (Array.isArray(value) && value.length >= 2) {
        points[name] = [finite(value[0]), finite(value[1])]
      } else if (value && typeof value === 'object') {
        const q = value as { x?: unknown; y?: unknown }
        points[name] = [finite(q.x), finite(q.y)]
      }
    }
    if (Object.keys(points).length === 0) return null
    return {
      type: 'geometry',
      title: text(r.title),
      points,
      segments: Array.isArray(r.segments)
        ? r.segments
            .map((s: any) => ({ from: text(s?.from), to: text(s?.to), label: text(s?.label), dashed: Boolean(s?.dashed) }))
            .filter((s: any) => points[s.from] && points[s.to])
            .slice(0, 40)
        : undefined,
      angles: Array.isArray(r.angles)
        ? r.angles
            .map((a: any) => ({ vertex: text(a?.vertex), from: text(a?.from), to: text(a?.to), label: text(a?.label), right: Boolean(a?.right) }))
            .filter((a: any) => points[a.vertex] && points[a.from] && points[a.to])
            .slice(0, 20)
        : undefined,
      marks: Array.isArray(r.marks)
        ? r.marks
            .map((m: any) => ({ at: text(m?.at), label: text(m?.label) }))
            .filter((m: any) => points[m.at])
            .slice(0, 20)
        : undefined,
      labels: Array.isArray(r.labels)
        ? r.labels
            .map((l: any) => ({ at: text(l?.at), text: text(l?.text) }))
            .filter((l: any) => points[l.at])
            .slice(0, 20)
        : undefined,
      caption: text(r.caption),
    }
  }

  return null
}

export function isEmptyFigure(figure: MathFigure | undefined): boolean {
  return !figure || figure.type === 'none'
}

export function figureTypeLabel(type: MathFigureType): string {
  switch (type) {
    case 'geometry': return '幾何圖'
    case 'function': return '函數圖'
    case 'number_line': return '數線'
    case 'coordinate_plane': return '座標圖'
    case 'table': return '表格'
    default: return '圖形'
  }
}

/** 安全計算常見函數表達式（不 eval、不執行任意程式碼） */
export function evaluateMathExpression(expression: string, x: number): number | null {
  const tokens = tokenize(expression.replace(/\s+/g, ''))
  if (!tokens) return null
  const safeTokens = tokens
  let pos = 0

  function peek(): string | undefined {
    return safeTokens[pos]
  }
  function consume(): string {
    return safeTokens[pos++]
  }
  function parseExpr(): number {
    let value = parseTerm()
    while (peek() === '+' || peek() === '-') {
      const op = consume()
      const right = parseTerm()
      value = op === '+' ? value + right : value - right
    }
    return value
  }
  function parseTerm(): number {
    let value = parseUnary()
    while (peek() === '*' || peek() === '/' || peek() === '×' || peek() === '÷' || peek() === '·') {
      const op = consume()
      const right = parseUnary()
      if (op === '/' || op === '÷') value = right === 0 ? Number.NaN : value / right
      else value *= right
    }
    return value
  }
  function parseUnary(): number {
    if (peek() === '+') { consume(); return parseUnary() }
    if (peek() === '-') { consume(); return -parseUnary() }
    return parsePower()
  }
  // 註：parsePower 由 parsePrimary + parsePower 組成，因此 -x^2 會解讀為 -(x^2)
  function parsePower(): number {
    const base = parsePrimary()
    if (peek() === '^') {
      consume()
      return Math.pow(base, parsePower())
    }
    return base
  }
  function parsePrimary(): number {
    let value: number
    const token = peek()
    if (token === undefined) throw new Error('missing')
    if (token === '(') {
      consume()
      value = parseExpr()
      if (consume() !== ')') throw new Error('unbalanced')
    } else {
      consume()
      if (/^(\d+(\.\d+)?|\.\d+)/.test(token)) {
        value = Number(token)
      } else if (token === 'x') {
        value = x
      } else if (token === 'π' || token === 'pi') {
        value = Math.PI
      } else if (token === 'e') {
        value = Math.E
      } else if (/^[a-zA-Z_]+$/.test(token)) {
        if (peek() !== '(') throw new Error('unknown')
        consume()
        const arg = parseExpr()
        if (consume() !== ')') throw new Error('unbalanced')
        switch (token) {
          case 'sin': value = Math.sin(arg); break
          case 'cos': value = Math.cos(arg); break
          case 'tan': value = Math.tan(arg); break
          case 'sqrt': value = arg < 0 ? Number.NaN : Math.sqrt(arg); break
          case 'abs': value = Math.abs(arg); break
          case 'ln': value = arg <= 0 ? Number.NaN : Math.log(arg); break
          case 'log': value = arg <= 0 ? Number.NaN : Math.log10(arg); break
          case 'exp': value = Math.exp(arg); break
          default: throw new Error('unknown function')
        }
      } else {
        throw new Error('invalid token')
      }
    }
    // 隱式乘法：2x、3(x+1)、(x+1)(x-1)
    const next = peek()
    if (next === 'x' || next === '(') {
      return value * parsePower()
    }
    return value
  }

  try {
    const value = parseExpr()
    if (pos !== safeTokens.length || !Number.isFinite(value)) return null
    return value
  } catch {
    return null
  }
}

function tokenize(expr: string): string[] | null {
  if (!expr || expr.length > 120) return null
  const out: string[] = []
  let i = 0
  while (i < expr.length) {
    const rest = expr.slice(i)
    const num = rest.match(/^(\d+(\.\d+)?|\.\d+)/)
    if (num) {
      out.push(num[0])
      i += num[0].length
      continue
    }
    const name = rest.match(/^[a-zA-Z_]+/)
    if (name) {
      const w = name[0]
      if (w === 'pi') out.push('π')
      else out.push(w)
      i += w.length
      continue
    }
    const c = expr[i]
    if (c === '×' || c === '·') { out.push('*'); i++; continue }
    if (c === '÷') { out.push('/'); i++; continue }
    if (c === '−' || c === '–') { out.push('-'); i++; continue }
    if ('+-*/^()xπ'.includes(c)) { out.push(c); i++; continue }
    return null
  }
  return out
}
