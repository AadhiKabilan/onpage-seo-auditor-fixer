import { useState, useEffect, useRef, useCallback } from 'react'
import {
  CheckCircle2, XCircle, Loader2, Download, Package,
  FileText, ChevronRight, AlertCircle, ChevronDown, ChevronUp,
  RefreshCw, RotateCcw
} from 'lucide-react'

const API = import.meta.env.VITE_API_URL || ''

/**
 * 10 AUDIT STEPS — matching the backend pipeline step IDs exactly.
 * Polling fallback maps backend status strings to these IDs.
 */
const AUDIT_STEPS = [
  { id: 'resolving_url',       label: 'URL Validation',       desc: 'Validating and normalising the target URL or folder path',                                  icon: '🔗', color: 'blue'    },
  { id: 'rendering_page',      label: 'Page Rendering',        desc: 'Launching headless Chromium to fully render the page with JavaScript',                       icon: '🖥️', color: 'purple'  },
  { id: 'dom_extraction',      label: 'DOM Extraction',        desc: 'Parsing raw HTML into a structured DOM tree — elements, attributes, nesting',                icon: '🌐', color: 'cyan'    },
  { id: 'asset_discovery',     label: 'Asset Discovery',       desc: 'Scanning the page for images, links, CSS, and script assets',                                icon: '🔍', color: 'teal'    },
  { id: 'seo_element_parsing', label: 'SEO Element Parsing',   desc: 'Extracting title, meta description, canonical, lang, viewport, and OG tags',                icon: '📋', color: 'indigo'  },
  { id: 'content_analysis',    label: 'Content Analysis',      desc: 'Analysing body content depth, keyword density, readability, and heading hierarchy',          icon: '📝', color: 'violet'  },
  { id: 'technical_checks',    label: 'Technical SEO Checks',  desc: 'Running automated checks: robots meta, structured data, Open Graph, mobile readiness',      icon: '⚙️', color: 'orange'  },
  { id: 'scoring',             label: 'Score Calculation',     desc: 'Applying weighted scoring model across all SEO dimensions to compute the final grade',        icon: '📊', color: 'amber'   },
  { id: 'generating_report',   label: 'Report Generation',     desc: 'Compiling all findings into a structured PDF audit report with recommendations',             icon: '📄', color: 'emerald' },
  { id: 'saving_snapshot',     label: 'Snapshot Generation',   desc: 'Capturing a full offline snapshot including all CSS, fonts, scripts, and images',             icon: '📸', color: 'pink'    },
]

const DEGRADE_STEP = {
  id: 'degrading', label: 'Applying SEO Degradations',
  desc: 'Intentionally removing SEO elements to simulate a degraded page for testing',
  icon: '🔧', color: 'red',
}

const STATUS = { PENDING: 'pending', RUNNING: 'running', DONE: 'done', ERROR: 'error' }

// Polling status → step ID mapping
const POLL_MAP = {
  resolving_url: 'resolving_url',
  crawling: 'rendering_page',
  rendering: 'rendering_page',
  dom_extraction: 'dom_extraction',
  asset_discovery: 'asset_discovery',
  seo_element_parsing: 'seo_element_parsing',
  content_analysis: 'content_analysis',
  degrading: 'degrading',
  detecting: 'technical_checks',
  technical_checks: 'technical_checks',
  scoring: 'scoring',
  generating_pdf: 'generating_report',
  snapshotting: 'saving_snapshot',
  saving_snapshot: 'saving_snapshot',
}

// ── Colour map ────────────────────────────────────────────────────────────────
const RING_COLORS = {
  blue:    'ring-blue-500/30 border-blue-500/40 bg-blue-500/5',
  purple:  'ring-purple-500/30 border-purple-500/40 bg-purple-500/5',
  cyan:    'ring-cyan-500/30 border-cyan-500/40 bg-cyan-500/5',
  teal:    'ring-teal-500/30 border-teal-500/40 bg-teal-500/5',
  indigo:  'ring-indigo-500/30 border-indigo-500/40 bg-indigo-500/5',
  violet:  'ring-violet-500/30 border-violet-500/40 bg-violet-500/5',
  orange:  'ring-orange-500/30 border-orange-500/40 bg-orange-500/5',
  amber:   'ring-amber-500/30 border-amber-500/40 bg-amber-500/5',
  emerald: 'ring-emerald-500/30 border-emerald-500/40 bg-emerald-500/5',
  pink:    'ring-pink-500/30 border-pink-500/40 bg-pink-500/5',
  red:     'ring-red-500/30 border-red-500/40 bg-red-500/5',
}
const ICON_COLORS = {
  blue: 'text-blue-400', purple: 'text-purple-400', cyan: 'text-cyan-400',
  teal: 'text-teal-400', indigo: 'text-indigo-400', violet: 'text-violet-400',
  orange: 'text-orange-400', amber: 'text-amber-400', emerald: 'text-emerald-400',
  pink: 'text-pink-400', red: 'text-red-400',
}

// ── ExpandableOutcome ──────────────────────────────────────────────────────────
function ExpandableOutcome({ outcome }) {
  const [expanded, setExpanded] = useState(false)
  if (!outcome) return null

  const lines = outcome.split(/[\n]/).map(s => s.trim()).filter(Boolean)
  const sentences = outcome.split(/\.\s+/).filter(Boolean)
  const isLong = outcome.length > 160 || lines.length > 3 || sentences.length > 3

  const downloadLog = () => {
    const blob = new Blob([outcome], { type: 'text/plain' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url; a.download = 'step_outcome.txt'; a.click()
    URL.revokeObjectURL(url)
  }

  const preview = isLong
    ? (lines.length > 1 ? lines.slice(0, 3).join('\n') : outcome.slice(0, 160)) + '…'
    : outcome

  return (
    <div className="px-4 pb-3">
      <div style={{ background: 'rgba(0,0,0,0.40)', border: '1px solid rgba(16,185,129,0.18)', borderRadius: '0.5rem', padding: '10px 12px' }}>
        <p style={{ fontSize: '10px', color: 'rgba(255,255,255,0.5)', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 6 }}>Outcome</p>
        {/* Force white text for readability */}
        <p style={{ fontSize: '12px', color: '#FFFFFF', lineHeight: 1.6, whiteSpace: 'pre-line' }}>
          {expanded ? outcome : preview}
        </p>
        {isLong && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginTop: 8 }}>
            <button onClick={() => setExpanded(e => !e)}
              style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 11, color: '#818cf8', background: 'none', border: 'none', cursor: 'pointer' }}>
              {expanded ? <><ChevronUp size={11} /> Show less</> : <><ChevronDown size={11} /> Show more</>}
            </button>
            <button onClick={downloadLog}
              style={{ fontSize: 11, color: 'rgba(255,255,255,0.35)', background: 'none', border: 'none', cursor: 'pointer', textDecoration: 'underline' }}>
              Download log
            </button>
          </div>
        )}
      </div>
    </div>
  )
}

// ── Step Card Component ───────────────────────────────────────────────────────
function StepCard({ step, status, outcome, assetProgress, stepNumber, onRetryAudit }) {
  const isDone    = status === STATUS.DONE
  const isRunning = status === STATUS.RUNNING
  const isError   = status === STATUS.ERROR
  const isPending = status === STATUS.PENDING

  const ringClass = isRunning ? RING_COLORS[step.color] || RING_COLORS.blue
                  : isDone    ? 'border-emerald-500/25 bg-emerald-500/3'
                  : isError   ? 'border-red-500/30 bg-red-500/5'
                  : 'border-white/5 opacity-40'

  const iconColor = ICON_COLORS[step.color] || 'text-brand-400'

  return (
    <div className={`rounded-xl border transition-all duration-500 overflow-hidden
      ${isRunning ? `ring-1 ${ringClass}` : ringClass}`}
    >
      {/* Card header */}
      <div className="flex items-center gap-3 px-4 py-3">
        <div className={`w-7 h-7 rounded-lg flex items-center justify-center text-xs font-bold shrink-0 transition-all duration-300
          ${isDone    ? 'bg-emerald-500/20 text-emerald-400'
          : isRunning ? `bg-white/10 ${iconColor}`
          : isError   ? 'bg-red-500/20 text-red-400'
          : 'bg-white/5 text-ink-700'}`}
        >
          {isDone    ? <CheckCircle2 size={14} className="text-emerald-400" />
          : isRunning ? <Loader2 size={14} className="animate-spin" />
          : isError   ? <XCircle size={14} />
          : stepNumber}
        </div>

        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className={`text-xs font-bold tracking-wide uppercase
              ${isDone    ? 'text-emerald-400'
              : isRunning ? 'text-white'
              : isError   ? 'text-red-400'
              : 'text-ink-600'}`}
            >
              {step.icon} {step.label}
            </span>
            {isRunning && <span style={{ fontSize: 11, color: '#818cf8', animation: 'pulse 2s infinite' }}>Processing…</span>}
            {isDone    && <span className="text-xs text-emerald-400/60">Complete</span>}
            {isError   && <span className="text-xs text-red-400/80">Failed</span>}
          </div>
          {(isRunning || isPending) && !isDone && (
            <p className="text-xs text-ink-500 mt-0.5 truncate">{step.desc}</p>
          )}
        </div>

        {isRunning && <ChevronRight size={14} className={`${iconColor} animate-pulse shrink-0`} />}
      </div>

      {/* Asset progress (snapshot step) */}
      {isRunning && assetProgress && (
        <div className="px-4 pb-3">
          <div className="text-xs text-ink-400 mb-1.5">
            Downloading assets: {assetProgress.done}/{assetProgress.total}
          </div>
          <div className="h-1 rounded-full bg-white/10 overflow-hidden">
            <div className="h-full rounded-full bg-brand-400 transition-all duration-300"
              style={{ width: `${assetProgress.total ? (assetProgress.done / assetProgress.total * 100) : 0}%` }}
            />
          </div>
        </div>
      )}

      {/* Outcome — appears when done */}
      {isDone && outcome && <ExpandableOutcome outcome={outcome} />}

      {/* Error state */}
      {isError && (
        <div className="px-4 pb-4 pt-1">
          <div className="rounded-lg bg-red-500/10 border border-red-500/20 px-3 py-2.5 mb-3">
            <p style={{ fontSize: 12, color: '#FFFFFF', fontWeight: 600, marginBottom: 4 }}>Step Failed</p>
            <p style={{ fontSize: 11, color: '#fca5a5', fontFamily: 'monospace' }}>
              Check the backend terminal for details.
            </p>
          </div>
          {onRetryAudit && (
            <div className="flex gap-2">
              <button onClick={onRetryAudit}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-red-500/20 hover:bg-red-500/30 text-red-300 border border-red-500/20 transition-all">
                <RotateCcw size={11} /> Retry Audit
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

// ── Main AuditProgress component ──────────────────────────────────────────────
export default function AuditProgress({
  auditId,
  demoDelayMs = 2000,
  showDegrade = false,
  onDone,
  onError,
  onRetryAudit,
}) {
  const allSteps = showDegrade
    ? [AUDIT_STEPS[0], AUDIT_STEPS[1], DEGRADE_STEP, ...AUDIT_STEPS.slice(2)]
    : AUDIT_STEPS

  const makeInitialStatuses = () => Object.fromEntries(allSteps.map(s => [s.id, STATUS.PENDING]))

  const [stepStatuses, setStepStatuses]     = useState(makeInitialStatuses)
  const [outcomes, setOutcomes]             = useState({})   // stepId → string
  const [assetProgress, setAssetProgress]   = useState(null)
  const [result, setResult]                 = useState(null)
  const [isDone, setIsDone]                 = useState(false)

  // Demo-delay queue: steps complete here only after ≥ demoDelayMs
  const pendingQueue  = useRef([])   // [{type,stepId,outcome}]
  const processing    = useRef(false)
  const stepStartAt   = useRef({})   // stepId → Date.now()

  const drainQueue = useCallback(async () => {
    if (processing.current) return
    processing.current = true

    while (pendingQueue.current.length > 0) {
      const item = pendingQueue.current.shift()

      if (item.type === 'step_done') {
        // Enforce minimum display time
        const startedAt = stepStartAt.current[item.stepId] || Date.now()
        const elapsed   = Date.now() - startedAt
        
        let targetDelay = demoDelayMs;
        // Apply random scaling for analytical feel on specific steps
        if (['technical_checks', 'scoring', 'generating_report'].includes(item.stepId)) {
          targetDelay = demoDelayMs * (1.5 + Math.random() * 2.0); // 1.5x to 3.5x
        }
        
        const wait      = Math.max(0, targetDelay - elapsed)
        if (wait > 0) await new Promise(r => setTimeout(r, wait))

        setStepStatuses(prev => ({ ...prev, [item.stepId]: STATUS.DONE }))
        if (item.outcome) {
          setOutcomes(prev => ({ ...prev, [item.stepId]: item.outcome }))
        }

      } else if (item.type === 'step_error') {
        setStepStatuses(prev => ({ ...prev, [item.stepId]: STATUS.ERROR }))
      }
    }

    processing.current = false
  }, [demoDelayMs])

  // Complete all remaining PENDING steps as done (for polled completion)
  const completeAllRemaining = useCallback(() => {
    setStepStatuses(prev => {
      const next = { ...prev }
      Object.keys(next).forEach(id => {
        if (next[id] === STATUS.RUNNING || next[id] === STATUS.PENDING) {
          next[id] = STATUS.DONE
        }
      })
      return next
    })
  }, [])

  useEffect(() => {
    if (!auditId) return
    let es = null
    let pollTimer = null
    let finished = false

    const finish = async (res) => {
      if (finished) return
      finished = true
      // Wait for queue to fully drain before signalling done
      while (pendingQueue.current.length > 0 || processing.current) {
        await new Promise(r => setTimeout(r, 100))
      }
      // Final: mark any leftover steps as done
      completeAllRemaining()
      await new Promise(r => setTimeout(r, 300)) // brief settle
      setResult(res)
      setIsDone(true)
      onDone?.(res)
    }

    const handlePayload = (payload) => {
      const { type, step: stepId, data } = payload

      if (type === 'step_started' && stepId) {
        stepStartAt.current[stepId] = Date.now()
        setStepStatuses(prev => ({ ...prev, [stepId]: STATUS.RUNNING }))
      }

      if (type === 'step_done' && stepId) {
        pendingQueue.current.push({
          type: 'step_done',
          stepId,
          outcome: data?.outcome || '',
        })
        drainQueue()
      }

      if (type === 'step_error' && stepId) {
        pendingQueue.current.push({ type: 'step_error', stepId })
        drainQueue()
      }

      if (type === 'asset_progress') {
        setAssetProgress({ done: data.done, total: data.total })
      }

      if (type === 'done') {
        clearInterval(pollTimer)
        fetch(`${API}/api/audit/${auditId}`)
          .then(r => r.json())
          .then(d => finish(d.result || d))
          .catch(() => finish({}))
      }

      if (type === 'error') {
        clearInterval(pollTimer)
        onError?.(data?.error || 'Unknown backend error')
      }
    }

    // ── Try SSE first ─────────────────────────────────────────────
    try {
      es = new EventSource(`${API}/api/audit/${auditId}/stream`)
      es.onmessage = (e) => {
        try { handlePayload(JSON.parse(e.data)) } catch { /* ignore */ }
      }
      // FastAPI sends named events
      ;['step_started', 'step_done', 'step_error', 'asset_progress', 'log', 'done', 'error']
        .forEach(evType => {
          es.addEventListener(evType, (e) => {
            try { handlePayload(JSON.parse(e.data)) } catch { /* ignore */ }
          })
        })
      es.onerror = () => {
        es?.close()
        startPolling()
      }
    } catch {
      startPolling()
    }

    // ── Polling fallback ──────────────────────────────────────────
    function startPolling() {
      if (pollTimer) return
      const pollOnce = async () => {
        try {
          const res = await fetch(`${API}/api/audit/${auditId}`)
          const d   = await res.json()

          // Map current backend status to which step is running
          const activeStepId = POLL_MAP[d.status] || POLL_MAP[d.current_step]
          if (activeStepId) {
            setStepStatuses(prev => {
              const next = { ...prev }
              let seenActive = false
              allSteps.forEach(s => {
                if (s.id === activeStepId) {
                  if (next[s.id] === STATUS.PENDING) {
                    stepStartAt.current[s.id] = Date.now()
                  }
                  next[s.id] = STATUS.RUNNING
                  seenActive = true
                } else if (!seenActive && next[s.id] !== STATUS.DONE) {
                  // Mark prior steps done
                  pendingQueue.current.push({ type: 'step_done', stepId: s.id, outcome: '' })
                }
              })
              return next
            })
            drainQueue()
          }

          if (d.status === 'done') {
            clearInterval(pollTimer)
            finish(d.result || d)
          }
          if (d.status === 'error') {
            clearInterval(pollTimer)
            onError?.(d.error || 'Backend error')
          }
        } catch { /* transient network error */ }
      }
      pollTimer = setInterval(pollOnce, 1500)
    }

    return () => {
      es?.close()
      clearInterval(pollTimer)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auditId])

  // Download helpers
  const downloadPdf = () => {
    if (result?.pdf_filename) window.open(`${API}/api/report/${result.pdf_filename}`, '_blank')
  }

  const downloadSnapshot = async () => {
    try {
      const res = await fetch(`${API}/api/snapshot/${auditId}/download`)
      if (!res.ok) {
        alert(res.status === 404 ? 'Snapshot not available for this audit.' : `Download error (${res.status})`)
        return
      }
      const blob = await res.blob()
      const url  = URL.createObjectURL(blob)
      const a    = document.createElement('a')
      a.href = url
      a.download = result?.snapshot_zip_name || `snapshot_${auditId.slice(0, 8)}.zip`
      document.body.appendChild(a); a.click()
      document.body.removeChild(a); URL.revokeObjectURL(url)
    } catch { alert('Snapshot download failed.') }
  }

  const doneCount = Object.values(stepStatuses).filter(s => s === STATUS.DONE).length
  const progress  = Math.round((doneCount / allSteps.length) * 100)

  return (
    <div className="space-y-3">
      {/* Progress bar */}
      <div className="glass rounded-xl px-4 py-3">
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs font-semibold text-ink-400 uppercase tracking-widest">
            {isDone ? 'Analysis Complete' : 'Audit Progress'}
          </span>
          <span className={`text-xs font-bold ${isDone ? 'text-emerald-400' : 'text-brand-300'}`}>
            {isDone ? '✓ Done' : `${progress}%`}
          </span>
        </div>
        <div className="h-1.5 rounded-full bg-white/5 overflow-hidden">
          <div
            className={`h-full rounded-full transition-all duration-700 ${isDone ? 'bg-emerald-400' : 'bg-gradient-to-r from-brand-500 to-brand-300'}`}
            style={{ width: `${isDone ? 100 : progress}%` }}
          />
        </div>
      </div>

      {/* ALL 10 step cards — always rendered */}
      <div className="space-y-2">
        {allSteps.map((step, idx) => (
          <StepCard
            key={step.id}
            step={step}
            stepNumber={idx + 1}
            status={stepStatuses[step.id] || STATUS.PENDING}
            outcome={outcomes[step.id] || ''}
            assetProgress={
              stepStatuses[step.id] === STATUS.RUNNING && step.id === 'saving_snapshot'
                ? assetProgress : null
            }
            onRetryAudit={stepStatuses[step.id] === STATUS.ERROR ? onRetryAudit : null}
          />
        ))}
      </div>

      {/* Download buttons — shown when ALL steps are done */}
      {isDone && result && (
        <div className="glass rounded-xl p-5 border border-emerald-500/30 bg-emerald-500/5 mt-2">
          <div className="flex items-center gap-2 mb-4">
            <CheckCircle2 size={18} className="text-emerald-400" />
            <span style={{ color: '#ffffff', fontWeight: 600, fontSize: 14 }}>
              All steps complete — downloads ready
            </span>
          </div>
          <div className="flex gap-3 flex-wrap">
            {result?.pdf_filename && (
              <button onClick={downloadPdf}
                className="flex items-center gap-2 px-4 py-2.5 rounded-lg bg-brand-500 hover:bg-brand-600 text-white text-sm font-medium transition-all hover:shadow-lg hover:shadow-brand-500/25">
                <FileText size={15} /> Download PDF Report
              </button>
            )}
            <button
              onClick={downloadSnapshot}
              title="Download snapshot ZIP"
              className="flex items-center gap-2 px-4 py-2.5 rounded-lg glass glass-hover text-sm font-medium text-ink-200 transition-all">
              <Package size={15} /> Download Snapshot ZIP
            </button>
          </div>
          {result?.snapshot_asset_count > 0 && (
            <p className="text-ink-500 text-xs mt-3">
              📸 Snapshot includes {result.snapshot_asset_count} saved assets
            </p>
          )}
        </div>
      )}
    </div>
  )
}
