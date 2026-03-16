import { useState, useEffect } from 'react'
import {
  ArrowLeft, ArrowRightLeft, TrendingUp, TrendingDown, Minus,
  CheckCircle2, XCircle, Loader2, Download, Eye, ChevronDown, ChevronUp
} from 'lucide-react'

const API = import.meta.env.VITE_API_URL || ''

function ScoreRing({ score, label, color }) {
  const r      = 40
  const circ   = 2 * Math.PI * r
  const offset = circ - (score / 100) * circ
  return (
    <div className="flex flex-col items-center gap-2">
      <svg width="100" height="100" viewBox="0 0 100 100">
        <circle cx="50" cy="50" r={r} fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth="8" />
        <circle
          cx="50" cy="50" r={r} fill="none"
          stroke={color} strokeWidth="8"
          strokeDasharray={circ}
          strokeDashoffset={isNaN(score) ? circ : offset}
          strokeLinecap="round"
          transform="rotate(-90 50 50)"
          style={{ transition: 'stroke-dashoffset 1s ease' }}
        />
        <text x="50" y="55" textAnchor="middle" fill="white" fontSize="18" fontWeight="bold">
          {score ?? '—'}
        </text>
      </svg>
      <span className="text-xs text-ink-400 font-medium">{label}</span>
    </div>
  )
}

function DeltaBadge({ delta }) {
  if (delta == null) return null
  if (delta > 0) return (
    <div className="flex items-center gap-1 px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/30">
      <TrendingUp size={14} className="text-emerald-400" />
      <span className="text-emerald-300 font-bold text-sm">+{delta} pts</span>
    </div>
  )
  if (delta < 0) return (
    <div className="flex items-center gap-1 px-3 py-1 rounded-full bg-red-500/15 border border-red-500/30">
      <TrendingDown size={14} className="text-red-400" />
      <span className="text-red-300 font-bold text-sm">{delta} pts</span>
    </div>
  )
  return (
    <div className="flex items-center gap-1 px-3 py-1 rounded-full bg-white/10 border border-white/20">
      <Minus size={14} className="text-ink-400" />
      <span className="text-ink-300 text-sm">No change</span>
    </div>
  )
}

function ChangeCard({ change, index }) {
  const [open, setOpen] = useState(index === 0)
  const conf = change.confidence ?? 80
  const confColor = conf >= 80 ? 'text-emerald-400' : conf >= 60 ? 'text-amber-400' : 'text-red-400'
  return (
    <div className="glass rounded-xl overflow-hidden border border-white/5">
      <button
        onClick={() => setOpen(o => !o)}
        className="w-full flex items-center gap-3 px-4 py-3 text-left hover:bg-white/3 transition-colors"
      >
        <CheckCircle2 size={14} className="text-emerald-400 shrink-0" />
        <span className="flex-1 text-sm font-medium text-white">{change.description || change.field}</span>
        <span className={`text-xs font-semibold ${confColor} shrink-0`}>{conf}% confidence</span>
        {open ? <ChevronUp size={13} className="text-ink-500 shrink-0" /> : <ChevronDown size={13} className="text-ink-500 shrink-0" />}
      </button>
      {open && (
        <div className="px-4 pb-4 space-y-3 border-t border-white/5 pt-3">
          {change.reason && (
            <p className="text-xs text-ink-400 leading-relaxed">{change.reason}</p>
          )}
          <div className="grid grid-cols-1 gap-2">
            {change.before && change.before !== 'MISSING' && (
              <div>
                <p className="text-xs text-ink-600 font-semibold uppercase tracking-widest mb-1">Before</p>
                <div className="rounded-lg bg-red-500/8 border border-red-500/20 px-3 py-2">
                  <p className="text-xs text-red-300 font-mono break-all">{change.before}</p>
                </div>
              </div>
            )}
            {change.after && (
              <div>
                <p className="text-xs text-ink-600 font-semibold uppercase tracking-widest mb-1">After</p>
                <div className="rounded-lg bg-emerald-500/8 border border-emerald-500/20 px-3 py-2">
                  <p className="text-xs text-emerald-300 font-mono break-all">{change.after}</p>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

/**
 * CompareView — Before/After comparison page for Module 3 fixes.
 *
 * Props:
 *   jobId    — audit job ID (for fetching compare data)
 *   onBack() — navigate back
 */
export default function CompareView({ jobId, onBack }) {
  const [data, setData]     = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError]   = useState('')

  useEffect(() => {
    if (!jobId) return
    fetch(`${API}/api/fix/${jobId}/compare`)
      .then(r => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`)
        return r.json()
      })
      .then(d => { setData(d); setLoading(false) })
      .catch(e => { setError(e.message); setLoading(false) })
  }, [jobId])

  const downloadOptimized = () => {
    window.open(`${API}/api/fix/${jobId}/download`, '_blank')
  }

  if (loading) return (
    <div className="min-h-screen flex flex-col">
      <div className="flex items-center gap-4 px-8 py-5 border-b border-white/5">
        <button onClick={onBack} className="p-2 rounded-lg glass glass-hover text-ink-400 hover:text-white transition-colors">
          <ArrowLeft size={18} />
        </button>
        <span className="font-semibold text-white flex items-center gap-2">
          <ArrowRightLeft size={16} className="text-purple-400" /> Before / After Comparison
        </span>
      </div>
      <div className="flex-1 flex items-center justify-center">
        <div className="flex items-center gap-3 text-ink-400">
          <Loader2 size={20} className="animate-spin text-brand-400" />
          <span className="text-sm">Loading comparison data…</span>
        </div>
      </div>
    </div>
  )

  if (error) return (
    <div className="min-h-screen flex flex-col">
      <div className="flex items-center gap-4 px-8 py-5 border-b border-white/5">
        <button onClick={onBack} className="p-2 rounded-lg glass glass-hover text-ink-400 hover:text-white transition-colors">
          <ArrowLeft size={18} />
        </button>
        <span className="font-semibold text-white">Before / After Comparison</span>
      </div>
      <div className="flex-1 flex items-center justify-center px-6">
        <div className="glass rounded-xl p-6 border border-red-500/30 max-w-md w-full text-center">
          <XCircle size={32} className="text-red-400 mx-auto mb-3" />
          <p className="text-white font-semibold mb-2">Comparison not available</p>
          <p className="text-xs text-red-400 font-mono">{error}</p>
          <p className="text-xs text-ink-500 mt-3">Run Module 3 fixes first to generate comparison data.</p>
        </div>
      </div>
    </div>
  )

  const before = data?.before || {}
  const after  = data?.after  || {}
  const changeDetails = data?.change_details || []
  const delta  = data?.delta

  return (
    <div className="min-h-screen flex flex-col">
      {/* Header */}
      <div className="flex items-center gap-4 px-8 py-5 border-b border-white/5">
        <button onClick={onBack} className="p-2 rounded-lg glass glass-hover text-ink-400 hover:text-white transition-colors">
          <ArrowLeft size={18} />
        </button>
        <div className="flex items-center gap-2">
          <ArrowRightLeft size={16} className="text-purple-400" />
          <span className="font-semibold text-white">Before / After Comparison</span>
          <span className="text-xs px-2 py-0.5 rounded-full bg-purple-500/20 text-purple-300 font-mono">Module 3</span>
        </div>
        <div className="ml-auto">
          <button
            onClick={downloadOptimized}
            className="flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/30 text-emerald-300 text-sm font-medium transition-all"
          >
            <Download size={14} /> Download Optimized HTML
          </button>
        </div>
      </div>

      <div className="flex-1 px-6 py-8">
        <div className="max-w-3xl mx-auto space-y-8">

          {/* Score comparison */}
          <div className="glass rounded-2xl p-6 border border-white/10">
            <h2 className="text-sm font-bold text-ink-400 uppercase tracking-widest mb-6">Score Comparison</h2>
            <div className="flex items-center justify-center gap-8">
              <ScoreRing score={before.score} label="Before" color="#EF4444" />
              <div className="flex flex-col items-center gap-2">
                <DeltaBadge delta={delta} />
                <ArrowRightLeft size={20} className="text-ink-600" />
              </div>
              <ScoreRing score={after.score} label="After" color="#10B981" />
            </div>
            <div className="mt-4 flex items-center justify-center gap-4 text-xs text-ink-500">
              <span>Before grade: <strong className="text-white">{before.grade || '—'}</strong></span>
              <span>→</span>
              <span>After grade: <strong className="text-white">{after.grade || '—'}</strong></span>
            </div>
          </div>

          {/* Field comparisons */}
          {before.fields && (
            <div className="glass rounded-2xl p-6 border border-white/10">
              <h2 className="text-sm font-bold text-ink-400 uppercase tracking-widest mb-4">Key Fields</h2>
              <div className="space-y-3">
                {[
                  { label: 'Title', key: 'title' },
                  { label: 'Meta Description', key: 'meta_description' },
                  { label: 'H1', key: 'h1_tags', isArray: true },
                  { label: 'Canonical', key: 'canonical_url' },
                  { label: 'Lang', key: 'lang_attribute' },
                ].map(({ label, key, isArray }) => {
                  const val = before.fields[key]
                  const display = isArray ? (val || []).join(', ') : (val || '')
                  if (!display) return null
                  const changed = changeDetails.some(c => c.field === key || c.field === key.replace('_tags', '').replace('_attribute', '').replace('_url', ''))
                  return (
                    <div key={key} className={`rounded-lg px-3 py-2 border ${changed ? 'border-emerald-500/30 bg-emerald-500/5' : 'border-white/5 bg-white/2'}`}>
                      <div className="flex items-center gap-2 mb-0.5">
                        <span className="text-xs font-semibold text-ink-500 uppercase tracking-widest">{label}</span>
                        {changed && <span className="text-xs text-emerald-400">✓ fixed</span>}
                      </div>
                      <p className="text-xs text-ink-300 font-mono break-all">{display}</p>
                    </div>
                  )
                })}
              </div>
            </div>
          )}

          {/* Change details */}
          {changeDetails.length > 0 && (
            <div>
              <h2 className="text-sm font-bold text-ink-400 uppercase tracking-widest mb-3">
                Applied Fixes ({data?.change_count || changeDetails.length})
              </h2>
              <div className="space-y-2">
                {changeDetails.map((c, i) => (
                  <ChangeCard key={i} change={c} index={i} />
                ))}
              </div>
            </div>
          )}

          {/* Preview link */}
          <div className="glass rounded-xl p-4 border border-brand-500/20 flex items-center gap-4">
            <Eye size={16} className="text-brand-400 shrink-0" />
            <div className="flex-1">
              <p className="text-sm text-white font-medium">Preview Optimized Page</p>
              <p className="text-xs text-ink-500 mt-0.5">View the fixed HTML in your browser</p>
            </div>
            <a
              href={`${API}/api/fix/${jobId}/preview`}
              target="_blank"
              rel="noopener noreferrer"
              className="px-4 py-2 rounded-lg bg-brand-500/20 hover:bg-brand-500/30 border border-brand-500/30 text-brand-300 text-sm font-medium transition-all"
            >
              Preview <span className="text-brand-500">↗</span>
            </a>
          </div>

        </div>
      </div>
    </div>
  )
}
