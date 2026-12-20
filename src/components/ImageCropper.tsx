import { useEffect, useRef, useState } from 'react'
import { approxDataUrlSize } from '../utils/image'

type BlurShape = 'rect' | 'circle'

interface Blur {
  id: number
  shape: BlurShape
  x: number
  y: number
  w: number
  h: number
  color: string
  opacity: number
}

interface Props {
  image: string
  onConfirm: (croppedDataUrl: string) => void
  onCancel: () => void
  onUseOriginal: () => void
}

type Handle =
  | 'tl' | 'tr' | 'bl' | 'br'
  | 't' | 'b' | 'l' | 'r'
  | 'move'

interface Sel { x: number; y: number; w: number; h: number }

const MIN_SIZE = 30  // 圖片自然像素

export default function ImageCropper({ image, onConfirm, onCancel, onUseOriginal }: Props) {
  const wrapRef = useRef<HTMLDivElement>(null)
  const [naturalSize, setNaturalSize] = useState<{ w: number; h: number }>({ w: 0, h: 0 })
  const [zoom, setZoom] = useState(1)            // 使用者額外縮放（1 = 適配）
  const [sel, setSel] = useState<Sel>({ x: 0, y: 0, w: 0, h: 0 })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const dragRef = useRef<{
    handle: Handle
    startX: number
    startY: number
    startSel: Sel
  } | null>(null)

  // 考卷提示遮蓋色塊（方形 / 圓形）
  const [blurMode, setBlurMode] = useState<'crop' | 'rect' | 'circle'>('crop')
  const [blurs, setBlurs] = useState<Blur[]>([])
  const [selectedBlurId, setSelectedBlurId] = useState<number | null>(null)
  const [blurColor, setBlurColor] = useState('#ffffff')
  const blurDragRef = useRef<{
    id: number
    handle: Handle | 'draw'
    startX: number
    startY: number
    start: Blur
  } | null>(null)
  const nextBlurId = useRef(1)

  // 載入圖片 → 預設選取 80% 中央
  useEffect(() => {
    const img = new Image()
    img.onload = () => {
      const w = img.naturalWidth
      const h = img.naturalHeight
      setNaturalSize({ w, h })
      setSel({ x: w * 0.1, y: h * 0.1, w: w * 0.8, h: h * 0.8 })
    }
    img.src = image
  }, [image])

  // 圖片在容器中的顯示尺寸（object-fit: contain）
  function getDisplay() {
    if (!wrapRef.current || !naturalSize.w) {
      return { offsetX: 0, offsetY: 0, dispW: 0, dispH: 0, scale: 1 }
    }
    const cw = wrapRef.current.clientWidth
    const ch = wrapRef.current.clientHeight
    const baseScale = Math.min(cw / naturalSize.w, ch / naturalSize.h)
    const s = baseScale * zoom
    const dispW = naturalSize.w * s
    const dispH = naturalSize.h * s
    return {
      offsetX: (cw - dispW) / 2,
      offsetY: (ch - dispH) / 2,
      dispW,
      dispH,
      scale: s,
    }
  }

  function onPointerDown(handle: Handle, e: React.PointerEvent) {
    if (blurMode !== 'crop') return // 色塊模式下不讓裁切 handle 蓋掉色塊操作
    e.preventDefault()
    e.stopPropagation()
    ;(e.target as Element).setPointerCapture(e.pointerId)
    dragRef.current = {
      handle,
      startX: e.clientX,
      startY: e.clientY,
      startSel: { ...sel },
    }
  }

  function onPointerMove(e: React.PointerEvent) {
    if (!dragRef.current) return
    const { scale } = getDisplay()
    if (scale <= 0) return
    const dx = (e.clientX - dragRef.current.startX) / scale
    const dy = (e.clientY - dragRef.current.startY) / scale
    const start = dragRef.current.startSel
    const next: Sel = { ...start }
    const h = dragRef.current.handle

    if (h === 'move') {
      next.x = clamp(start.x + dx, 0, naturalSize.w - start.w)
      next.y = clamp(start.y + dy, 0, naturalSize.h - start.h)
    } else {
      // 左邊
      if (h === 'tl' || h === 'l' || h === 'bl') {
        const newX = clamp(start.x + dx, 0, start.x + start.w - MIN_SIZE)
        next.w = start.x + start.w - newX
        next.x = newX
      }
      // 右邊
      if (h === 'tr' || h === 'r' || h === 'br') {
        next.w = clamp(start.w + dx, MIN_SIZE, naturalSize.w - start.x)
      }
      // 上邊
      if (h === 'tl' || h === 't' || h === 'tr') {
        const newY = clamp(start.y + dy, 0, start.y + start.h - MIN_SIZE)
        next.h = start.y + start.h - newY
        next.y = newY
      }
      // 下邊
      if (h === 'bl' || h === 'b' || h === 'br') {
        next.h = clamp(start.h + dy, MIN_SIZE, naturalSize.h - start.y)
      }
    }
    setSel(next)
  }

  function onPointerUp(e: React.PointerEvent) {
    dragRef.current = null
    try { (e.target as Element).releasePointerCapture(e.pointerId) } catch {}
  }


  function reset() {
    if (!naturalSize.w) return
    setSel({ x: naturalSize.w * 0.1, y: naturalSize.h * 0.1, w: naturalSize.w * 0.8, h: naturalSize.h * 0.8 })
    setZoom(1)
  }

  function setBlurModeSafe(next: 'crop' | 'rect' | 'circle') {
    setBlurMode(next)
    if (next !== 'crop') setSelectedBlurId(null)
  }

  function makeBlur(shape: BlurShape): Blur {
    const w = naturalSize.w
    const h = naturalSize.h
    const size = Math.max(48, Math.min(w, h) * 0.18)
    const id = nextBlurId.current++
    return {
      id,
      shape,
      x: Math.max(0, (w - size) / 2),
      y: Math.max(0) // 先置中，之後可拖動
        + Math.max(0, (h - size) / 2),
      w: size,
      h: size,
      color: blurColor,
      opacity: 0.96,
    }
  }

  function addBlur(shape: BlurShape) {
    if (!naturalSize.w) return
    const b = makeBlur(shape)
    setBlurs(prev => [...prev, b])
    setBlurMode(shape)
    setSelectedBlurId(b.id)
  }

  function startBlurDrag(id: number, e: React.PointerEvent, handle: Handle | 'draw') {
    e.preventDefault()
    e.stopPropagation()
    e.currentTarget.setPointerCapture(e.pointerId)
    const item = blurs.find(b => b.id === id)
    if (!item) return
    blurDragRef.current = {
      id,
      handle,
      startX: e.clientX,
      startY: e.clientY,
      start: { ...item },
    }
    setSelectedBlurId(id)
  }

  function onBlurMove(e: React.PointerEvent) {
    if (!blurDragRef.current) return
    const { id, handle, startX, startY, start } = blurDragRef.current
    const scale = getDisplay().scale
    if (scale <= 0) return
    const dx = (e.clientX - startX) / scale
    const dy = (e.clientY - startY) / scale
    const next: Blur = { ...start }
    if (handle === 'move' || handle === 'draw') {
      next.x = clamp(start.x + dx, 0, naturalSize.w - start.w)
      next.y = clamp(start.y + dy, 0, naturalSize.h - start.h)
    }
    if (handle === 'tl' || handle === 'tr' || handle === 'bl' || handle === 'br') {
      if (handle === 'tl' || handle === 'bl') {
        const nx = clamp(start.x + dx, 0, start.x + start.w - MIN_SIZE)
        next.w = start.x + start.w - nx
        next.x = nx
      } else {
        next.w = clamp(start.w + dx, MIN_SIZE, naturalSize.w - start.x)
      }
      if (handle === 'tl' || handle === 'tr') {
        const ny = clamp(start.y + dy, 0, start.y + start.h - MIN_SIZE)
        next.h = start.y + start.h - ny
        next.y = ny
      } else {
        next.h = clamp(start.h + dy, MIN_SIZE, naturalSize.h - start.y)
      }
    }
    setBlurs(prev => prev.map(b => (b.id === id ? next : b)))
  }

  function onStartBlurDraw(e: React.PointerEvent) {
    if (blurMode === 'crop' || !naturalSize.w) return
    // 只有點在空白處（不是色塊 / 裁切 handle）才新增色塊
    if (e.target !== e.currentTarget) return
    const d = getDisplay()
    const rx = (e.clientX - d.offsetX) / d.scale
    const ry = (e.clientY - d.offsetY) / d.scale
    const x = clamp(rx, 0, naturalSize.w - MIN_SIZE)
    const y = clamp(ry, 0, naturalSize.h - MIN_SIZE)
    const size = Math.max(MIN_SIZE, Math.min(naturalSize.w - x, naturalSize.h - y, Math.min(naturalSize.w, naturalSize.h) * 0.18))
    const shape: BlurShape = blurMode === 'circle' ? 'circle' : 'rect'
    const id = nextBlurId.current++
    const b: Blur = { id, shape, x, y, w: size, h: size, color: blurColor, opacity: 0.96 }
    setBlurs(prev => [...prev, b])
    setSelectedBlurId(id)
    e.currentTarget.setPointerCapture(e.pointerId)
    blurDragRef.current = {
      id,
      handle: 'draw',
      startX: e.clientX,
      startY: e.clientY,
      start: { ...b },
    }
  }

  function onPointerUpCommon(e: React.PointerEvent) {
    dragRef.current = null
    blurDragRef.current = null
    try { (e.currentTarget as Element).releasePointerCapture(e.pointerId) } catch {}
  }

  function updateSelectedBlur(patch: Partial<Pick<Blur, 'color' | 'opacity'>>) {
    if (selectedBlurId == null) return
    setBlurs(prev => prev.map(b => (b.id === selectedBlurId ? { ...b, ...patch } : b)))
  }

  async function confirm() {
    if (sel.w < 1 || sel.h < 1) return
    setBusy(true)
    setError('')
    try {
      const cropped = await getCroppedImg(image, sel, blurs)
      const kb = (approxDataUrlSize(cropped) / 1024).toFixed(0)
      console.info(`[sqa] 裁切完成：${kb} KB`)
      onConfirm(cropped)
    } catch (e: any) {
      setError(`裁切失敗：${e?.message ?? e}`)
    } finally {
      setBusy(false)
    }
  }

  const { offsetX, offsetY, dispW, dispH, scale } = getDisplay()

  // 螢幕座標 = 圖片座標 × scale + offset
  const boxLeft = offsetX + sel.x * scale
  const boxTop = offsetY + sel.y * scale
  const boxW = sel.w * scale
  const boxH = sel.h * scale
  const naturalW = naturalSize.w
  const naturalH = naturalSize.h
  const selRatio = naturalW > 0 && naturalH > 0
    ? `${(sel.w / naturalW * 100).toFixed(0)}% × ${(sel.h / naturalH * 100).toFixed(0)}%`
    : ''

  return (
    <div className="space-y-3">
      <div className="text-xs text-slate-600 leading-relaxed">
        {blurMode === 'crop'
          ? '✂️ 拖移四角 / 四邊改裁切範圍，框內拖移移動位置。想用整張可按「使用原圖」。'
          : '🖍️ 點圖片空白處新增色塊；拖色塊可移動，拖四角可改大小。色塊會一起存進圖片。'}
      </div>

      {/* 工具切換 */}
      <div className="grid grid-cols-4 gap-1.5">
        <button
          onClick={() => setBlurModeSafe('crop')}
          className={`text-xs py-2 rounded-lg border ${blurMode === 'crop' ? 'bg-primary-600 text-white border-primary-600' : 'bg-white text-slate-600 border-slate-200'}`}
        >
          ✂️ 裁切
        </button>
        <button
          onClick={() => addBlur('rect')}
          className={`text-xs py-2 rounded-lg border ${blurMode === 'rect' ? 'bg-primary-600 text-white border-primary-600' : 'bg-white text-slate-600 border-slate-200'}`}
        >
          ⬛ 方形色塊
        </button>
        <button
          onClick={() => addBlur('circle')}
          className={`text-xs py-2 rounded-lg border ${blurMode === 'circle' ? 'bg-primary-600 text-white border-primary-600' : 'bg-white text-slate-600 border-slate-200'}`}
        >
          ⚫ 圓形色塊
        </button>
        <button
          onClick={() => { setBlurs([]); setSelectedBlurId(null) }}
          className="text-xs py-2 rounded-lg border bg-white text-slate-600 border-slate-200"
          disabled={blurs.length === 0}
        >
          🧹 清除色塊
        </button>
      </div>

      {blurMode !== 'crop' && selectedBlurId != null && (() => {
        const b = blurs.find(x => x.id === selectedBlurId)
        if (!b) return null
        return (
          <div className="flex flex-wrap items-center gap-2 rounded-lg bg-slate-50 border border-slate-200 p-2 text-xs">
            <span className="text-slate-500">色塊顏色</span>
            {['#ffffff', '#111111', '#eab308', '#f87171', '#60a5fa', '#86efac'].map(c => (
              <button
                key={c}
                onClick={() => { setBlurColor(c); updateSelectedBlur({ color: c }) }}
                className={`w-6 h-6 rounded border-2 ${b.color === c ? 'border-primary-600' : 'border-slate-300'}`}
                style={{ background: c }}
                aria-label={`色塊顏色 ${c}`}
              />
            ))}
            <input
              type="color"
              value={b.color}
              onChange={e => { setBlurColor(e.target.value); updateSelectedBlur({ color: e.target.value }) }}
              className="w-8 h-6 p-0 border rounded"
              aria-label="自訂色塊顏色"
            />
            <label className="flex items-center gap-1 ml-1">
              不透明度
              <input
                type="range"
                min={0.2} max={1} step={0.02}
                value={b.opacity}
                onChange={e => updateSelectedBlur({ opacity: parseFloat(e.target.value) })}
                className="w-20"
              />
            </label>
            <button
              onClick={() => { setBlurs(prev => prev.filter(x => x.id !== b.id)); setSelectedBlurId(null) }}
              className="text-rose-600 ml-auto"
            >
              🗑️ 刪除此色塊
            </button>
          </div>
        )
      })()}

      <div
        ref={wrapRef}
        className={`relative w-full bg-slate-900 rounded-xl overflow-hidden touch-none ${blurMode !== 'crop' ? 'cursor-crosshair' : ''}`}
        style={{ height: '60vh', maxHeight: 480 }}
        onPointerMove={e => { onPointerMove(e); onBlurMove(e) }}
        onPointerUp={e => { onPointerUp(e); onPointerUpCommon(e) }}
        onPointerCancel={e => { onPointerUp(e); onPointerUpCommon(e) }}
        onPointerDown={e => { if (blurMode !== 'crop') onStartBlurDraw(e) }}
      >
        {/* 圖片（不可拖拉，純顯示） */}
        {naturalW > 0 && (
          <img
            src={image}
            alt=""
            draggable={false}
            className="absolute select-none pointer-events-none"
            style={{
              left: offsetX,
              top: offsetY,
              width: dispW,
              height: dispH,
            }}
          />
        )}

        {/* 暗化遮罩（用 box-shadow 蓋在外面） */}
        {naturalW > 0 && (
          <div
            className="absolute pointer-events-none"
            style={{
              left: boxLeft,
              top: boxTop,
              width: boxW,
              height: boxH,
              boxShadow: '0 0 0 9999px rgba(0,0,0,0.55)',
              border: '2px solid white',
            }}
          />
        )}

        {/* 8 個拖拉 handle + 中央 move */}
        {naturalW > 0 && (
          <>
            {/* 四角 */}
            <Handle x={boxLeft - 10} y={boxTop - 10} onPointerDown={e => onPointerDown('tl', e)} cursor="nwse-resize" />
            <Handle x={boxLeft + boxW - 10} y={boxTop - 10} onPointerDown={e => onPointerDown('tr', e)} cursor="nesw-resize" />
            <Handle x={boxLeft - 10} y={boxTop + boxH - 10} onPointerDown={e => onPointerDown('bl', e)} cursor="nesw-resize" />
            <Handle x={boxLeft + boxW - 10} y={boxTop + boxH - 10} onPointerDown={e => onPointerDown('br', e)} cursor="nwse-resize" />
            {/* 四邊中點 */}
            <Handle x={boxLeft + boxW / 2 - 10} y={boxTop - 6} onPointerDown={e => onPointerDown('t', e)} cursor="ns-resize" small />
            <Handle x={boxLeft + boxW / 2 - 10} y={boxTop + boxH - 6} onPointerDown={e => onPointerDown('b', e)} cursor="ns-resize" small />
            <Handle x={boxLeft - 6} y={boxTop + boxH / 2 - 10} onPointerDown={e => onPointerDown('l', e)} cursor="ew-resize" small />
            <Handle x={boxLeft + boxW - 6} y={boxTop + boxH / 2 - 10} onPointerDown={e => onPointerDown('r', e)} cursor="ew-resize" small />
            {/* 中央 move */}
            <div
              className="absolute"
              style={{
                left: boxLeft,
                top: boxTop,
                width: boxW,
                height: boxH,
                cursor: 'move',
              }}
              onPointerDown={e => onPointerDown('move', e)}
            />
          </>
        )}

        {/* 框選資訊（寬 × 高 in % of 原圖） */}
        {naturalW > 0 && (
          <div
            className="absolute text-[10px] text-white bg-black/60 rounded px-1.5 py-0.5 pointer-events-none"
            style={{ left: boxLeft + 4, top: boxTop + 4 }}
          >
            {selRatio}
          </div>
        )}

        {/* 考卷提示遮蓋色塊 */}
        {naturalW > 0 && blurs.map(b => {
          const bx = offsetX + b.x * scale
          const by = offsetY + b.y * scale
          const bw = b.w * scale
          const bh = b.h * scale
          const selected = b.id === selectedBlurId
          return (
            <div
              key={b.id}
              className="absolute"
              style={{
                left: bx,
                top: by,
                width: bw,
                height: bh,
                background: b.color,
                opacity: b.opacity,
                borderRadius: b.shape === 'circle' ? '9999px' : '4px',
                border: selected ? '2px solid #2563eb' : '1px dashed rgba(148,163,184,0.9)',
                touchAction: 'none',
              }}
              onPointerDown={e => {
                startBlurDrag(b.id, e, 'move')
              }}
            >
              {selected && (
                <>
                  {([
                    ['tl', bx, by, 'nwse-resize'],
                    ['tr', bx + bw - 12, by, 'nesw-resize'],
                    ['bl', bx, by + bh - 12, 'nesw-resize'],
                    ['br', bx + bw - 12, by + bh - 12, 'nwse-resize'],
                  ] as const).map(([handle, hx, hy, cursor]) => (
                    <div
                      key={handle}
                      className="absolute bg-white border-2 border-primary-600 rounded-full touch-none"
                      style={{ left: hx - bx, top: hy - by, width: 12, height: 12, cursor }}
                      onPointerDown={e => startBlurDrag(b.id, e, handle)}
                    />
                  ))}
                </>
              )}
            </div>
          )
        })}
      </div>

      {/* 縮放控制（雙軸都能放大看得更清楚再框選） */}
      <div className="flex items-center gap-3">
        <span className="text-xs text-slate-500 shrink-0">放大</span>
        <input
          type="range"
          min={1}
          max={3}
          step={0.05}
          value={zoom}
          onChange={e => setZoom(parseFloat(e.target.value))}
          className="flex-1"
        />
        <span className="text-xs text-slate-500 w-10 text-right">{zoom.toFixed(2)}×</span>
      </div>

      {error && (
        <div className="rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-sm p-2">
          {error}
        </div>
      )}

      <div className="grid grid-cols-2 gap-2">
        <button onClick={onCancel} className="btn-secondary text-sm py-2">取消</button>
        <button
          onClick={() => { reset(); setBlurs([]); setSelectedBlurId(null); setBlurMode('crop') }}
          className="btn-secondary text-sm py-2"
        >
          ↺ 重置
        </button>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <button
          onClick={() => { setBlurModeSafe('crop'); onUseOriginal() }}
          className="btn-secondary text-sm py-2"
        >
          使用原圖
        </button>
        <button onClick={confirm} disabled={busy} className="btn-primary text-sm py-2">
          {busy ? '處理中…' : (blurs.length > 0 ? '✓ 套用並使用裁切' : '✓ 使用裁切')}
        </button>
      </div>
    </div>
  )
}

function Handle({
  x, y, onPointerDown, cursor, small,
}: {
  x: number; y: number
  onPointerDown: (e: React.PointerEvent) => void
  cursor: string
  small?: boolean
}) {
  const size = small ? 12 : 20
  return (
    <div
      className="absolute bg-white border-2 border-primary-600 rounded-full touch-none"
      style={{
        left: x,
        top: y,
        width: size,
        height: size,
        cursor,
      }}
      onPointerDown={onPointerDown}
    />
  )
}

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n))
}

async function getCroppedImg(src: string, sel: Sel, blurs: Blur[]): Promise<string> {
  const image = await new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = reject
    img.src = src
  })

  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(sel.w))
  canvas.height = Math.max(1, Math.round(sel.h))
  const ctx = canvas.getContext('2d')!
  ctx.drawImage(
    image,
    sel.x, sel.y, sel.w, sel.h,
    0, 0, canvas.width, canvas.height,
  )

  // 把色塊畫進去（色塊座標是原圖座標，要扣掉裁切偏移）
  for (const b of blurs) {
    const x = b.x - sel.x
    const y = b.y - sel.y
    ctx.save()
    ctx.globalAlpha = b.opacity
    ctx.fillStyle = b.color
    if (b.shape === 'circle') {
      ctx.beginPath()
      ctx.ellipse(x + b.w / 2, y + b.h / 2, b.w / 2, b.h / 2, 0, 0, Math.PI * 2)
      ctx.fill()
    } else {
      ctx.fillRect(x, y, b.w, b.h)
    }
    ctx.restore()
  }

  return canvas.toDataURL('image/jpeg', 0.9)
}
