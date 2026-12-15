// 數學五類圖形重畫元件（實驗版）
// 只支援 geometry / function / number_line / coordinate_plane / table
// 不執行 AI 回傳的原始 SVG/HTML；由前端 SVG/HTML 渲染器重建
import { useMemo } from 'react'
import {
  evaluateMathExpression,
  figureTypeLabel,
  isEmptyFigure,
  type CoordinatePlaneFigure,
  type FigurePoint,
  type FunctionFigure,
  type GeometryFigure,
  type MathFigure,
  type NumberLineFigure,
  type TableFigure,
} from '../ai/mathFigure'

interface FigureRedrawingProps {
  figure?: MathFigure
  originalImage?: string
  showCompare?: boolean
}

const SVG_STYLE = { fontFamily: 'system-ui, -apple-system, "Segoe UI", sans-serif' }
const COLORS = ['#2563eb', '#dc2626', '#059669', '#7c3aed', '#d97706']

function smallText(x: number, y: number, text: string, opts: { anchor?: 'start' | 'middle' | 'end'; fill?: string; size?: number; weight?: number } = {}) {
  return (
    <text
      x={x}
      y={y}
      textAnchor={opts.anchor ?? 'middle'}
      fill={opts.fill ?? '#334155'}
      fontSize={opts.size ?? 13}
      fontWeight={opts.weight ?? 500}
      style={SVG_STYLE}
    >
      {text}
    </text>
  )
}

export default function FigureRedrawing({ figure, originalImage, showCompare = true }: FigureRedrawingProps) {
  if (isEmptyFigure(figure)) return null
  const f = figure as MathFigure

  return (
    <div className="card p-3 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="text-sm font-semibold text-slate-700">
          ✏️ 重畫圖（實驗版・{figureTypeLabel(f.type)}）
        </div>
        {showCompare && originalImage && (
          <span className="text-[11px] text-amber-700 bg-amber-50 border border-amber-200 rounded px-2 py-0.5">
            請對照原圖確認
          </span>
        )}
      </div>

      <div className={showCompare && originalImage ? 'grid grid-cols-1 md:grid-cols-2 gap-3' : ''}>
        {showCompare && originalImage && (
          <div>
            <div className="text-xs text-slate-400 mb-1">淡化原圖（對照）</div>
            <img
              src={originalImage}
              alt="淡化原圖"
              className="rounded border border-slate-200 w-full object-contain max-h-72 bg-white"
            />
          </div>
        )}
        <div>
          <div className="text-xs text-slate-400 mb-1">向量重畫圖</div>
          <div className="rounded border border-slate-200 bg-white p-2 overflow-auto">
            <MathFigureView figure={f} />
          </div>
        </div>
      </div>
    </div>
  )
}

function MathFigureView({ figure }: { figure: MathFigure }) {
  switch (figure.type) {
    case 'geometry':
      return <GeometryView figure={figure} />
    case 'function':
      return <FunctionView figure={figure} />
    case 'number_line':
      return <NumberLineView figure={figure} />
    case 'coordinate_plane':
      return <CoordinatePlaneView figure={figure} />
    case 'table':
      return <TableView figure={figure} />
    default:
      return null
  }
}

function CaptionBlock({ title, caption }: { title?: string; caption?: string }) {
  if (!title && !caption) return null
  return (
    <div className="mb-2 space-y-0.5">
      {title && <div className="text-xs font-semibold text-slate-700">{title}</div>}
      {caption && <div className="text-[11px] text-slate-500">{caption}</div>}
    </div>
  )
}

// ── 幾何圖 ────────────────────────────────────────────

function GeometryView({ figure }: { figure: GeometryFigure }) {
  const BOUNDS = { xMin: -100, xMax: 100, yMin: -100, yMax: 100 }
  const W = 440
  const H = 320
  const entries = Object.entries(figure.points)
  const xs = entries.map(([, p]) => p[0])
  const ys = entries.map(([, p]) => p[1])
  const minX = Math.min(...xs)
  const maxX = Math.max(...xs)
  const minY = Math.min(...ys)
  const maxY = Math.max(...ys)
  const spanX = maxX - minX || 1
  const spanY = maxY - minY || 1
  const pad = 40
  const innerW = W - pad * 2
  const innerH = H - pad * 2
  const scale = Math.min(innerW / spanX, innerH / spanY, 20)
  const offsetX = pad + (innerW - spanX * scale) / 2
  const offsetY = pad + (innerH - spanY * scale) / 2
  const project = (p: FigurePoint) => ({
    x: offsetX + (p[0] - minX) * scale,
    y: H - (offsetY + (p[1] - minY) * scale),
  })
  const projected = new Map(entries.map(([name, p]) => [name, project(p)]))

  function lineTo(a: string, b: string, label?: string, dashed?: boolean) {
    const pa = projected.get(a)
    const pb = projected.get(b)
    if (!pa || !pb) return null
    const midX = (pa.x + pb.x) / 2
    const midY = (pa.y + pb.y) / 2
    return (
      <g key={`seg-${a}-${b}-${label ?? ''}`}>
        <line
          x1={pa.x}
          y1={pa.y}
          x2={pb.x}
          y2={pb.y}
          stroke="#1e293b"
          strokeWidth={1.8}
          strokeDasharray={dashed ? '5 5' : undefined}
        />
        {label && smallText(midX, midY - 6, label, { fill: '#0f172a' })}
      </g>
    )
  }

  function angleView(a: NonNullable<GeometryFigure['angles']>[number]) {
    const vertex = figure.points[a.vertex]
    const from = figure.points[a.from]
    const to = figure.points[a.to]
    if (!vertex || !from || !to) return null
    const pv = project(vertex)
    const pf = project(from)
    const pt = project(to)
    const v1 = { x: pf.x - pv.x, y: pf.y - pv.y }
    const v2 = { x: pt.x - pv.x, y: pt.y - pv.y }
    const l1 = Math.hypot(v1.x, v1.y) || 1
    const l2 = Math.hypot(v2.x, v2.y) || 1
    const n1 = { x: v1.x / l1, y: v1.y / l1 }
    const n2 = { x: v2.x / l2, y: v2.y / l2 }
    const radius = 18
    const p1 = { x: pv.x + n1.x * radius, y: pv.y + n1.y * radius }
    const p2 = { x: pv.x + n2.x * radius, y: pv.y + n2.y * radius }
    const cross = n1.x * n2.y - n1.y * n2.x
    const sweep = cross > 0 ? 0 : 1
    const mid = {
      x: pv.x + (n1.x + n2.x) * radius * 0.8,
      y: pv.y + (n1.y + n2.y) * radius * 0.8,
    }
    return (
      <g key={`angle-${a.vertex}-${a.from}-${a.to}`}>
        {a.right ? (
          <path
            d={`M ${pv.x + n1.x * radius} ${pv.y + n1.y * radius} L ${pv.x + (n1.x + n2.x) * radius} ${pv.y + (n1.y + n2.y) * radius} L ${pv.x + n2.x * radius} ${pv.y + n2.y * radius}`}
            fill="none"
            stroke="#2563eb"
            strokeWidth={1.4}
          />
        ) : (
          <path
            d={`M ${p1.x} ${p1.y} A ${radius} ${radius} 0 0 ${sweep} ${p2.x} ${p2.y}`}
            fill="none"
            stroke="#2563eb"
            strokeWidth={1.4}
          />
        )}
        {a.label && smallText(mid.x * 1.18 - pv.x * 0.18, mid.y * 1.18 - pv.y * 0.18, a.label, { fill: '#2563eb', size: 12 })}
      </g>
    )
  }

  return (
    <div>
      <CaptionBlock title={figure.title} caption={figure.caption} />
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto max-h-[420px]">
        <rect x="0" y="0" width={W} height={H} fill="#fff" />
        {figure.segments?.map(s => lineTo(s.from, s.to, s.label, s.dashed))}
        {figure.angles?.map(angleView)}
        {entries.map(([name, p]) => {
          const pp = projected.get(name)!
          const mark = figure.marks?.find(m => m.at === name)
          const label = figure.labels?.find(l => l.at === name)
          const dy = p[1] > (minY + maxY) / 2 ? -12 : 20
          return (
            <g key={`pt-${name}`}>
              <circle cx={pp.x} cy={pp.y} r={4} fill="#1e293b" />
              {label ? smallText(pp.x, dy < 0 ? pp.y - 12 : pp.y + 20, label.text, { weight: 600 }) : null}
              {mark?.label ? smallText(pp.x + 14, pp.y - 10, mark.label, { fill: '#dc2626', size: 12 }) : null}
            </g>
          )
        })}
        {entries.map(([name, p]) => {
          const pp = projected.get(name)!
          if (figure.labels?.some(l => l.at === name)) return null
          const dy = p[1] > (minY + maxY) / 2 ? -12 : 20
          return <g key={`name-${name}`}>{smallText(pp.x, pp.y + dy, name, { weight: 600 })}</g>
        })}
      </svg>
      <div className="text-[10px] text-slate-400 mt-1">
        重畫座標依照 AI 給的相對位置；比例與長度僅為示意，請對照原圖（bounds {BOUNDS.xMin}~{BOUNDS.xMax}）。
      </div>
    </div>
  )
}

// ── 函數圖 ────────────────────────────────────────────

function FunctionView({ figure }: { figure: FunctionFigure }) {
  const xMin = figure.x_min ?? -10
  const xMax = figure.x_max ?? 10
  const yMin = figure.y_min ?? -10
  const yMax = figure.y_max ?? 10
  const spanX = xMax - xMin || 1
  const spanY = yMax - yMin || 1
  const W = 440
  const H = 320
  const pad = 28
  const innerW = W - pad * 2
  const innerH = H - pad * 2
  const sx = (x: number) => pad + ((x - xMin) / spanX) * innerW
  const sy = (y: number) => H - pad - ((y - yMin) / spanY) * innerH

  const curves = figure.curves.map((curve, idx) => {
    const from = curve.sampling?.min_x ?? xMin
    const to = curve.sampling?.max_x ?? xMax
    const steps = 240
    const pieces: Array<Array<{ x: number; y: number }>> = []
    let current: Array<{ x: number; y: number }> = []
    let previous: { x: number; y: number } | null = null
    for (let i = 0; i <= steps; i++) {
      const x = from + ((to - from) * i) / steps
      const y = evaluateMathExpression(curve.expression, x)
      if (y === null || y < yMin - spanY * 2 || y > yMax + spanY * 2) {
        if (current.length > 1) pieces.push(current)
        current = []
        previous = null
        continue
      }
      const point = { x: sx(x), y: sy(y) }
      if (previous && Math.abs(point.y - previous.y) > innerH * 1.3) {
        if (current.length > 1) pieces.push(current)
        current = []
      }
      current.push(point)
      previous = point
    }
    if (current.length > 1) pieces.push(current)
    return { curve, pieces, color: curve.color || COLORS[idx % COLORS.length] }
  })

  const ticksX = tickValues(xMin, xMax)
  const ticksY = tickValues(yMin, yMax)

  return (
    <div>
      <CaptionBlock title={figure.title} caption={figure.caption} />
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto max-h-[420px]">
        <rect x="0" y="0" width={W} height={H} fill="#fff" />
        {ticksX.map(t => (
          <line key={`gx-${t}`} x1={sx(t)} y1={pad} x2={sx(t)} y2={H - pad} stroke="#e2e8f0" strokeWidth={1} />
        ))}
        {ticksY.map(t => (
          <line key={`gy-${t}`} x1={pad} y1={sy(t)} x2={W - pad} y2={sy(t)} stroke="#e2e8f0" strokeWidth={1} />
        ))}
        {yMin <= 0 && yMax >= 0 && (
          <line x1={pad} y1={sy(0)} x2={W - pad} y2={sy(0)} stroke="#64748b" strokeWidth={1.3} />
        )}
        {xMin <= 0 && xMax >= 0 && (
          <line x1={sx(0)} y1={pad} x2={sx(0)} y2={H - pad} stroke="#64748b" strokeWidth={1.3} />
        )}
        {ticksX.filter(t => t !== 0).map(t => (
          <g key={`tx-${t}`}>
            <line x1={sx(t)} y1={sy(0) - 4} x2={sx(t)} y2={sy(0) + 4} stroke="#64748b" strokeWidth={1} />
            {smallText(sx(t), sy(0) + 17, String(t), { size: 10 })}
          </g>
        ))}
        {ticksY.filter(t => t !== 0).map(t => (
          <g key={`ty-${t}`}>
            <line x1={sx(0) - 4} y1={sy(t)} x2={sx(0) + 4} y2={sy(t)} stroke="#64748b" strokeWidth={1} />
            {smallText(sx(0) - 10, sy(t) + 3, String(t), { size: 10, anchor: 'end' })}
          </g>
        ))}
        {curves.map(({ curve, pieces, color }, idx) => (
          <g key={`curve-${idx}`}>
            {pieces.map((piece, pi) => (
              <polyline
                key={pi}
                points={piece.map(p => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')}
                fill="none"
                stroke={color}
                strokeWidth={2.2}
                strokeDasharray={curve.dashed ? '6 5' : undefined}
                strokeLinejoin="round"
                strokeLinecap="round"
              />
            ))}
          </g>
        ))}
        {figure.points?.map((p, idx) => (
          <g key={`pt-${idx}`}>
            <circle cx={sx(p.x)} cy={sy(p.y)} r={4} fill="#dc2626" />
            {p.label ? smallText(sx(p.x) + 8, sy(p.y) - 8, p.label, { size: 11, anchor: 'start', fill: '#b91c1c' }) : null}
          </g>
        ))}
        {smallText(W - pad - 2, sy(0) - 8, 'x', { anchor: 'end', size: 12 })}
        {smallText(sx(0) + 8, pad + 6, 'y', { anchor: 'start', size: 12 })}
      </svg>
      <div className="flex flex-wrap gap-3 mt-2 text-xs">
        {figure.curves.map((curve, idx) => (
          <span key={`legend-${idx}`} className="flex items-center gap-1 text-slate-600">
            <span className="inline-block w-4 h-0.5" style={{ background: curve.color || COLORS[idx % COLORS.length] }} />
            y = {curve.expression}
          </span>
        ))}
      </div>
    </div>
  )
}

function tickValues(min: number, max: number): number[] {
  const span = max - min || 1
  const raw = span / 8
  const mag = Math.pow(10, Math.floor(Math.log10(raw || 1)))
  const step = Math.ceil(raw / mag) * mag
  const out: number[] = []
  const start = Math.ceil(min / step) * step
  for (let v = start; v <= max + 1e-9; v += step) {
    out.push(Number(v.toFixed(6)))
    if (out.length > 30) break
  }
  return out
}

// ── 數線 ──────────────────────────────────────────────

function NumberLineView({ figure }: { figure: NumberLineFigure }) {
  const W = 440
  const H = 120
  const pad = 30
  const min = figure.min
  const max = figure.max
  const span = max - min || 1
  const sx = (v: number) => pad + ((v - min) / span) * (W - pad * 2)
  const y = 62
  const step = figure.step || 1
  const ticks: number[] = []
  for (let v = min; v <= max + 1e-9; v += step) {
    ticks.push(Number(v.toFixed(6)))
    if (ticks.length > 60) break
  }
  return (
    <div>
      <CaptionBlock title={figure.title} caption={figure.caption} />
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto max-h-[160px]">
        <rect x="0" y="0" width={W} height={H} fill="#fff" />
        <line x1={pad} y1={y} x2={W - pad} y2={y} stroke="#334155" strokeWidth={1.8} />
        <polygon points={`${W - pad + 7},${y} ${W - pad},${y - 4} ${W - pad},${y + 4}`} fill="#334155" />
        {ticks.map(t => (
          <g key={`tick-${t}`}>
            <line x1={sx(t)} y1={y - 5} x2={sx(t)} y2={y + 5} stroke="#475569" strokeWidth={1.2} />
            {smallText(sx(t), y + 22, String(t), { size: 11 })}
          </g>
        ))}
        {figure.intervals?.map((interval, idx) => (
          <g key={`interval-${idx}`}>
            <line
              x1={sx(interval.from)}
              y1={y}
              x2={sx(interval.to)}
              y2={y}
              stroke={COLORS[idx % COLORS.length]}
              strokeWidth={5}
              markerStart={interval.from_open ? 'url(#open-start)' : undefined}
            />
            <circle
              cx={sx(interval.from)}
              cy={y}
              r={5}
              fill={interval.from_open ? '#fff' : COLORS[idx % COLORS.length]}
              stroke={COLORS[idx % COLORS.length]}
              strokeWidth={2}
            />
            <circle
              cx={sx(interval.to)}
              cy={y}
              r={5}
              fill={interval.to_open ? '#fff' : COLORS[idx % COLORS.length]}
              stroke={COLORS[idx % COLORS.length]}
              strokeWidth={2}
            />
            {interval.label && smallText((sx(interval.from) + sx(interval.to)) / 2, y - 14, interval.label, { fill: COLORS[idx % COLORS.length], size: 12 })}
          </g>
        ))}
        {figure.points?.map((p, idx) => (
          <g key={`point-${idx}`}>
            <circle
              cx={sx(p.value)}
              cy={y}
              r={5}
              fill={p.open ? '#fff' : '#dc2626'}
              stroke="#dc2626"
              strokeWidth={2}
            />
            {p.label && smallText(sx(p.value), y - 16, p.label, { fill: '#b91c1c', size: 12 })}
          </g>
        ))}
      </svg>
    </div>
  )
}

// ── 座標圖 ────────────────────────────────────────────

function CoordinatePlaneView({ figure }: { figure: CoordinatePlaneFigure }) {
  const W = 440
  const H = 320
  const pad = 28
  const xMin = figure.x_min
  const xMax = figure.x_max
  const yMin = figure.y_min
  const yMax = figure.y_max
  const spanX = xMax - xMin || 1
  const spanY = yMax - yMin || 1
  const sx = (x: number) => pad + ((x - xMin) / spanX) * (W - pad * 2)
  const sy = (y: number) => H - pad - ((y - yMin) / spanY) * (H - pad * 2)
  const ticksX = tickValues(xMin, xMax)
  const ticksY = tickValues(yMin, yMax)
  const asPair = (p: FigurePoint | { x: number; y: number }): FigurePoint =>
    Array.isArray(p) ? p : [p.x, p.y]

  return (
    <div>
      <CaptionBlock title={figure.title} caption={figure.caption} />
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto max-h-[420px]">
        <rect x="0" y="0" width={W} height={H} fill="#fff" />
        {ticksX.map(t => (
          <line key={`gx-${t}`} x1={sx(t)} y1={pad} x2={sx(t)} y2={H - pad} stroke="#e2e8f0" strokeWidth={1} />
        ))}
        {ticksY.map(t => (
          <line key={`gy-${t}`} x1={pad} y1={sy(t)} x2={W - pad} y2={sy(t)} stroke="#e2e8f0" strokeWidth={1} />
        ))}
        {yMin <= 0 && yMax >= 0 && (
          <line x1={pad} y1={sy(0)} x2={W - pad} y2={sy(0)} stroke="#64748b" strokeWidth={1.4} />
        )}
        {xMin <= 0 && xMax >= 0 && (
          <line x1={sx(0)} y1={pad} x2={sx(0)} y2={H - pad} stroke="#64748b" strokeWidth={1.4} />
        )}
        {ticksX.filter(t => t !== 0).map(t => (
          <g key={`tx-${t}`}>
            <line x1={sx(t)} y1={sy(0) - 4} x2={sx(t)} y2={sy(0) + 4} stroke="#64748b" strokeWidth={1} />
            {smallText(sx(t), sy(0) + 17, String(t), { size: 10 })}
          </g>
        ))}
        {ticksY.filter(t => t !== 0).map(t => (
          <g key={`ty-${t}`}>
            <line x1={sx(0) - 4} y1={sy(t)} x2={sx(0) + 4} y2={sy(t)} stroke="#64748b" strokeWidth={1} />
            {smallText(sx(0) - 10, sy(t) + 3, String(t), { size: 10, anchor: 'end' })}
          </g>
        ))}
        {figure.polygons?.map((poly, idx) => (
          <polygon
            key={`poly-${idx}`}
            points={poly.points.map(p => { const q = asPair(p); return `${sx(q[0])},${sy(q[1])}` }).join(' ')}
            fill={(poly.color || COLORS[idx % COLORS.length]) + '22'}
            stroke={poly.color || COLORS[idx % COLORS.length]}
            strokeWidth={1.8}
          />
        ))}
        {figure.lines?.map((line, idx) => (
          <polyline
            key={`line-${idx}`}
            points={line.points.map(p => { const q = asPair(p); return `${sx(q[0])},${sy(q[1])}` }).join(' ')}
            fill="none"
            stroke={line.color || COLORS[idx % COLORS.length]}
            strokeWidth={2.2}
            strokeDasharray={line.dashed ? '6 5' : undefined}
          />
        ))}
        {figure.circles?.map((circle, idx) => (
          <circle
            key={`circle-${idx}`}
            cx={sx(asPair(circle.center)[0])}
            cy={sy(asPair(circle.center)[1])}
            r={Math.abs(xMax - xMin) ? Math.abs(circle.radius) * ((W - pad * 2) / spanX) : 20}
            fill="none"
            stroke={circle.color || COLORS[idx % COLORS.length]}
            strokeWidth={2}
          />
        ))}
        {figure.points?.map((p, idx) => (
          <g key={`pt-${idx}`}>
            <circle cx={sx(p.x)} cy={sy(p.y)} r={4} fill="#dc2626" />
            {p.label && smallText(sx(p.x) + 8, sy(p.y) - 8, p.label, { size: 11, anchor: 'start', fill: '#b91c1c' })}
          </g>
        ))}
        {smallText(W - pad - 2, sy(0) - 8, 'x', { anchor: 'end', size: 12 })}
        {smallText(sx(0) + 8, pad + 6, 'y', { anchor: 'start', size: 12 })}
      </svg>
      <div className="text-[10px] text-slate-400 mt-1">
        座標範圍：x ∈ [{figure.x_min}, {figure.x_max}]，y ∈ [{figure.y_min}, {figure.y_max}]
      </div>
    </div>
  )
}

// ── 表格 ──────────────────────────────────────────────

function TableView({ figure }: { figure: TableFigure }) {
  return (
    <div>
      <CaptionBlock title={figure.title} caption={figure.caption} />
      <div className="overflow-auto">
        <table className="w-full text-sm border-collapse">
          <thead>
            <tr>
              {figure.headers.map((h, idx) => (
                <th key={`h-${idx}`} className="border border-slate-300 bg-slate-50 px-3 py-2 text-left font-semibold">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {figure.rows.map((row, ri) => (
              <tr key={`r-${ri}`}>
                {row.map((cell, ci) => (
                  <td key={`c-${ri}-${ci}`} className="border border-slate-300 px-3 py-2 align-top">
                    {cell}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
