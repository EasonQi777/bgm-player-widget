import { useState, useEffect, useRef, type PointerEvent } from 'react'

const TRACKS = [
  { title: 'Neon Drift', artist: 'Synthwave Collective', duration: 214 },
  { title: 'Glass Ocean', artist: 'Pale Blue', duration: 187 },
  { title: 'Late Orbit', artist: 'Cosmonaut', duration: 243 },
]

function formatTime(s: number) {
  const m = Math.floor(s / 60)
  const ss = Math.floor(s % 60)
  return `${m}:${ss.toString().padStart(2, '0')}`
}

function arcPath(cx: number, cy: number, r: number, progress: number) {
  if (progress <= 0) return ''
  if (progress >= 1) progress = 0.9999
  const startAngle = -Math.PI / 2
  const endAngle = startAngle + progress * 2 * Math.PI
  const x1 = cx + r * Math.cos(startAngle)
  const y1 = cy + r * Math.sin(startAngle)
  const x2 = cx + r * Math.cos(endAngle)
  const y2 = cy + r * Math.sin(endAngle)
  const large = progress > 0.5 ? 1 : 0
  return `M ${x1} ${y1} A ${r} ${r} 0 ${large} 1 ${x2} ${y2}`
}

type Phase = 'idle' | 'dragging' | 'exit' | 'enter'

// One disc rendered at a given x offset + rotation
function Disc({ rotation, progress }: { rotation: number; progress: number }) {
  const S = 260, cx = S / 2, cy = S / 2, R = 118, discR = 90
  const dotAngle = -Math.PI / 2 + progress * 2 * Math.PI
  const dotX = cx + R * Math.cos(dotAngle)
  const dotY = cy + R * Math.sin(dotAngle)

  return (
    <svg width={S} height={S} style={{ display: 'block', overflow: 'visible' }}>
      <defs>
        <linearGradient id="pgGrad" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#5a6fff" />
          <stop offset="100%" stopColor="#a78bfa" />
        </linearGradient>
        <radialGradient id="discGrad" cx="40%" cy="38%" r="65%">
          <stop offset="0%" stopColor="#2e3248" />
          <stop offset="40%" stopColor="#1a1d2a" />
          <stop offset="100%" stopColor="#0e1018" />
        </radialGradient>
        <filter id="glow">
          <feGaussianBlur stdDeviation="3" result="blur" />
          <feMerge><feMergeNode in="blur" /><feMergeNode in="SourceGraphic" /></feMerge>
        </filter>
      </defs>

      {/* Track ring */}
      <circle cx={cx} cy={cy} r={R} fill="none" stroke="rgba(255,255,255,0.07)" strokeWidth={3} />

      {/* Progress arc */}
      {progress > 0 && (
        <path d={arcPath(cx, cy, R, progress)} fill="none" stroke="url(#pgGrad)" strokeWidth={3} strokeLinecap="round" filter="url(#glow)" />
      )}
      {progress > 0 && (
        <circle cx={dotX} cy={dotY} r={5} fill="#a78bfa" filter="url(#glow)" />
      )}

      {/* Spinning disc */}
      <g transform={`rotate(${rotation} ${cx} ${cy})`}>
        <circle cx={cx} cy={cy} r={discR} fill="url(#discGrad)" />
        {Array.from({ length: 12 }).map((_, i) => {
          const a1 = (i / 12) * 2 * Math.PI
          const a2 = ((i + 1) / 12) * 2 * Math.PI
          const hue = (i / 12) * 360
          const x1 = cx + discR * 0.3 * Math.cos(a1)
          const y1 = cy + discR * 0.3 * Math.sin(a1)
          const x2 = cx + discR * Math.cos(a1)
          const y2 = cy + discR * Math.sin(a1)
          const x3 = cx + discR * Math.cos(a2)
          const y3 = cy + discR * Math.sin(a2)
          const x4 = cx + discR * 0.3 * Math.cos(a2)
          const y4 = cy + discR * 0.3 * Math.sin(a2)
          return (
            <path key={i} d={`M ${x1} ${y1} L ${x2} ${y2} A ${discR} ${discR} 0 0 1 ${x3} ${y3} L ${x4} ${y4} A ${discR * 0.3} ${discR * 0.3} 0 0 0 ${x1} ${y1} Z`} fill={`hsla(${hue},70%,65%,0.06)`} />
          )
        })}
        {[30, 42, 55, 67, 76, 83].map(r => (
          <circle key={r} cx={cx} cy={cy} r={r} fill="none" stroke="rgba(255,255,255,0.04)" strokeWidth={0.8} />
        ))}
        <circle cx={cx} cy={cy} r={22} fill="#1a1c28" stroke="rgba(255,255,255,0.1)" strokeWidth={1} />
        <circle cx={cx} cy={cy} r={14} fill="#13151f" stroke="rgba(255,255,255,0.06)" strokeWidth={0.8} />
        <ellipse cx={cx - 5} cy={cy - 6} rx={6} ry={4} fill="rgba(255,255,255,0.06)" transform={`rotate(-30 ${cx} ${cy})`} />
        <circle cx={cx} cy={cy} r={5} fill="#0a0b10" />
      </g>
    </svg>
  )
}

const DRAG_THRESHOLD = 50
const EXIT_DISTANCE = 340

export default function App() {
  const [playing, setPlaying] = useState(false)
  const [trackIdx, setTrackIdx] = useState(0)
  const [elapsed, setElapsed] = useState(0)
  const [rotation, setRotation] = useState(0)
  const [phase, setPhase] = useState<Phase>('idle')
  const [dragX, setDragX] = useState(0)
  // direction of the exit: -1 = left (next), +1 = right (prev)
  const [exitDir, setExitDir] = useState<-1 | 1>(-1)
  const [incomingIdx, setIncomingIdx] = useState(1)

  const dragStartX = useRef<number | null>(null)
  const rafRef = useRef<number | null>(null)
  const lastTimeRef = useRef<number>(0)
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const phaseRef = useRef<Phase>('idle')
  phaseRef.current = phase

  const track = TRACKS[trackIdx]
  const incomingTrack = TRACKS[incomingIdx]
  const progress = elapsed / track.duration

  // Smooth spin
  useEffect(() => {
    if (playing) {
      const step = (now: number) => {
        if (lastTimeRef.current) {
          const delta = now - lastTimeRef.current
          setRotation(r => r + (delta / 3000) * 360)
        }
        lastTimeRef.current = now
        rafRef.current = requestAnimationFrame(step)
      }
      lastTimeRef.current = 0
      rafRef.current = requestAnimationFrame(step)
    } else {
      if (rafRef.current) cancelAnimationFrame(rafRef.current)
    }
    return () => { if (rafRef.current) cancelAnimationFrame(rafRef.current) }
  }, [playing])

  // Elapsed
  useEffect(() => {
    if (playing) {
      intervalRef.current = setInterval(() => {
        setElapsed(e => {
          if (e + 1 >= track.duration) {
            triggerSkip(-1, (trackIdx + 1) % TRACKS.length)
            return 0
          }
          return e + 1
        })
      }, 1000)
    } else {
      if (intervalRef.current) clearInterval(intervalRef.current)
    }
    return () => { if (intervalRef.current) clearInterval(intervalRef.current) }
  }, [playing, track.duration, trackIdx])

  const triggerSkip = (dir: -1 | 1, nextIdx: number) => {
    if (phaseRef.current !== 'idle' && phaseRef.current !== 'dragging') return
    setExitDir(dir)
    setIncomingIdx(nextIdx)
    setDragX(0)
    setPhase('exit')
    setElapsed(0)
    setTimeout(() => {
      setTrackIdx(nextIdx)
      setPhase('enter')
      setTimeout(() => {
        setPhase('idle')
      }, 380)
    }, 350)
  }

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (phase !== 'idle') return
    dragStartX.current = e.clientX
    ;(e.currentTarget as HTMLDivElement).setPointerCapture(e.pointerId)
  }

  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (dragStartX.current === null || phase === 'exit' || phase === 'enter') return
    const dx = e.clientX - dragStartX.current
    setDragX(dx)
    if (Math.abs(dx) > 8 && phase === 'idle') setPhase('dragging')
  }

  const onPointerUp = (e: PointerEvent<HTMLDivElement>) => {
    if (dragStartX.current === null) return
    const dx = e.clientX - dragStartX.current

    if (phase === 'dragging') {
      if (dx < -DRAG_THRESHOLD) {
        // dragged left → next
        triggerSkip(-1, (trackIdx + 1) % TRACKS.length)
      } else if (dx > DRAG_THRESHOLD) {
        // dragged right → prev
        triggerSkip(1, (trackIdx - 1 + TRACKS.length) % TRACKS.length)
      } else {
        // snap back
        setDragX(0)
        setPhase('idle')
      }
    } else if (phase === 'idle') {
      setPlaying(p => !p)
    }

    dragStartX.current = null
  }

  // Compute transform for current disc
  let currentX = 0
  let currentOpacity = 1
  let currentTransition = 'none'

  if (phase === 'dragging') {
    currentX = dragX
    currentTransition = 'none'
  } else if (phase === 'exit') {
    currentX = exitDir * EXIT_DISTANCE
    currentOpacity = 0
    currentTransition = 'transform 0.35s cubic-bezier(0.4,0,1,1), opacity 0.3s ease'
  } else if (phase === 'enter') {
    currentX = 0
    currentOpacity = 1
    currentTransition = 'transform 0.38s cubic-bezier(0,0,0.2,1), opacity 0.3s ease'
  } else {
    currentX = 0
    currentTransition = dragX !== 0 ? 'transform 0.3s cubic-bezier(0.34,1.56,0.64,1)' : 'none'
  }

  // Incoming disc: enters from opposite side
  const incomingStartX = -exitDir * EXIT_DISTANCE
  let incomingX = incomingStartX
  let incomingOpacity = 0
  let incomingTransition = 'none'

  if (phase === 'exit') {
    incomingX = incomingStartX
    incomingOpacity = 0
  } else if (phase === 'enter') {
    incomingX = 0
    incomingOpacity = 1
    incomingTransition = 'transform 0.38s cubic-bezier(0,0,0.2,1), opacity 0.3s ease'
  }

  const showIncoming = phase === 'exit' || phase === 'enter'

  // Tilt disc slightly during drag
  const tiltDeg = phase === 'dragging' ? Math.max(-18, Math.min(18, dragX * 0.08)) : 0

  return (
    <div
      style={{
        width: '100%',
        minHeight: '100vh',
        background: '#0c0e14',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        fontFamily: '"DM Sans", sans-serif',
        userSelect: 'none',
        overflow: 'hidden',
      }}
    >
      {/* Track info */}
      <div style={{ textAlign: 'center', marginBottom: 16, minHeight: 56 }}>
        <div style={{ fontSize: 11, letterSpacing: '0.14em', textTransform: 'uppercase', color: 'rgba(255,255,255,0.28)', marginBottom: 5, fontFamily: '"DM Mono", monospace' }}>
          {playing ? 'Now Playing' : 'Paused'}
        </div>
        <div style={{ fontSize: 20, fontWeight: 600, color: '#fff', letterSpacing: '-0.02em', transition: 'opacity 0.2s', opacity: showIncoming ? 0 : 1 }}>
          {showIncoming ? incomingTrack.title : track.title}
        </div>
        <div style={{ fontSize: 13, color: 'rgba(255,255,255,0.4)', marginTop: 3, transition: 'opacity 0.2s', opacity: showIncoming ? 0 : 1 }}>
          {showIncoming ? incomingTrack.artist : track.artist}
        </div>
      </div>

      {/* Disc stage */}
      <div
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        style={{
          position: 'relative',
          width: 260,
          height: 260,
          cursor: phase === 'dragging' ? 'grabbing' : phase === 'idle' ? 'pointer' : 'default',
          touchAction: 'none',
        }}
      >
        {/* Ambient glow */}
        <div style={{
          position: 'absolute', top: '50%', left: '50%',
          transform: 'translate(-50%,-50%)',
          width: 200, height: 200, borderRadius: '50%',
          background: playing
            ? 'radial-gradient(circle, rgba(80,110,255,0.3) 0%, transparent 70%)'
            : 'radial-gradient(circle, rgba(80,110,255,0.07) 0%, transparent 70%)',
          transition: 'background 0.6s',
          pointerEvents: 'none',
        }} />

        {/* Incoming disc (behind) */}
        {showIncoming && (
          <div style={{
            position: 'absolute', top: 0, left: 0,
            transform: `translateX(${incomingX}px)`,
            opacity: incomingOpacity,
            transition: incomingTransition,
            pointerEvents: 'none',
          }}>
            <Disc rotation={rotation} progress={0} />
          </div>
        )}

        {/* Current disc */}
        <div style={{
          position: 'absolute', top: 0, left: 0,
          transform: `translateX(${currentX}px) rotate(${tiltDeg}deg)`,
          opacity: currentOpacity,
          transition: currentTransition,
          pointerEvents: 'none',
        }}>
          <Disc rotation={rotation} progress={progress} />
        </div>

        {/* Play/pause icon — fixed center, never moves */}
        <div style={{
          position: 'absolute', top: '50%', left: '50%',
          transform: 'translate(-50%, -50%)',
          pointerEvents: 'none',
          opacity: phase === 'idle' ? 1 : 0,
          transition: 'opacity 0.2s',
        }}>
          {!playing ? (
            <svg width={32} height={32} viewBox="0 0 32 32" style={{ opacity: 0.75 }}>
              <polygon points="8,4 28,16 8,28" fill="white" />
            </svg>
          ) : (
            <svg width={32} height={32} viewBox="0 0 32 32" style={{ opacity: 0.55 }}>
              <rect x={6} y={5} width={8} height={22} rx={2} fill="white" />
              <rect x={18} y={5} width={8} height={22} rx={2} fill="white" />
            </svg>
          )}
        </div>
      </div>

      {/* Time */}
      <div style={{ display: 'flex', gap: 120, marginTop: 12 }}>
        <span style={{ fontSize: 11, color: 'rgba(255,255,255,0.32)', fontFamily: '"DM Mono", monospace' }}>
          {formatTime(elapsed)}
        </span>
        <span style={{ fontSize: 11, color: 'rgba(255,255,255,0.32)', fontFamily: '"DM Mono", monospace' }}>
          {formatTime(track.duration)}
        </span>
      </div>

      {/* Hint */}
      <div style={{
        marginTop: 20,
        fontSize: 11,
        color: phase === 'dragging'
          ? (dragX < -DRAG_THRESHOLD ? 'rgba(167,139,250,0.9)' : dragX > DRAG_THRESHOLD ? 'rgba(167,139,250,0.9)' : 'rgba(255,255,255,0.35)')
          : 'rgba(255,255,255,0.2)',
        letterSpacing: '0.08em',
        textTransform: 'uppercase',
        transition: 'color 0.15s',
        minHeight: 18,
      }}>
        {phase === 'dragging'
          ? (dragX < -DRAG_THRESHOLD ? '← next' : dragX > DRAG_THRESHOLD ? 'prev →' : 'drag to skip')
          : 'drag to skip'}
      </div>

      {/* Track dots */}
      <div style={{ display: 'flex', gap: 6, marginTop: 14 }}>
        {TRACKS.map((_, i) => (
          <div key={i} style={{
            width: i === trackIdx ? 18 : 6,
            height: 6,
            borderRadius: 3,
            background: i === trackIdx
              ? 'linear-gradient(to right, #5a6fff, #a78bfa)'
              : 'rgba(255,255,255,0.15)',
            transition: 'all 0.3s ease',
          }} />
        ))}
      </div>
    </div>
  )
}
