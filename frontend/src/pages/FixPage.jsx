import { useState } from 'react'
import {
  ArrowLeft, Wrench, CheckCircle2, Loader2, Download, Eye, EyeOff,
  TrendingUp, TrendingDown, Minus, XCircle, AlertTriangle, FileCode2,
  ArrowRightLeft
} from 'lucide-react'

const API = import.meta.env.VITE_API_URL || ''

function ScoreBar({ label, before, after }) {
  const delta = after - before
  const Icon  = delta > 0 ? TrendingUp : delta < 0 ? TrendingDown : Minus
  const color = delta > 0 ? 'text-emerald-400' : delta < 0 ? 'text-red-400' : 'text-ink-400'
  return (
    <div className="flex items-center gap-3">
      <span className="text-xs text-ink-500 w-12 shrink-0">{label}</span>
      <div className="flex-1 h-2 rounded-full bg-white/5 overflow-hidden relative">
        <div className="absolute h-full rounded-full bg-white/10 transition-all duration-700" style={{ width: `${before}%` }} />
        <div className={`absolute h-full rounded-full transition-all duration-1000 delay-300 ${delta >= 0 ? 'bg-emerald-400' : 'bg-red-400'}`} style={{ width: `${after}%` }} />
      </div>
      <div className="flex items-center gap-1 w-20 shrink-0 justify-end">
        <span className="text-xs font-mono text-white">{after}</span>
        <Icon size={12} className={color} />
        <span className={`text-xs font-bold ${color}`}>{delta > 0 ? '+' : ''}{delta}</span>
      </div>
    </div>
  )
}

export default function FixPage({ result, jobId, optimization, onBack, onCompare, onReaudit }) {
  const [status, setStatus]       = useState('idle') // idle | applying | done | error
  const [fixResult, setFixResult] = useState(null)
  const [error, setError]         = useState('')
  const [showPreview, setPreview] = useState(false)

  const safeString = (val) => typeof val === 'object' ? JSON.stringify(val) : String(val || '');
  const safeLength = (val) => typeof val === 'string' ? val.length : 0;

  const applyFixes = async () => {
    setStatus('applying')
    setError('')
    try {
      const res = await fetch(`${API}/api/fix/${jobId}`, { method: 'POST' })
      if (!res.ok) {
        const err = await res.json().catch(() => ({}))
        throw new Error(err.detail || 'Fix application failed')
      }
      const data = await res.json()
      setFixResult(data)
      setStatus('done')
    } catch (e) {
      setError(e.message || 'Fix failed')
      setStatus('error')
    }
  }

  const downloadFixed = () => {
    window.open(`${API}/api/fix/${jobId}/download`, '_blank')
  }

  const downloadSnapshotZip = () => {
    window.open(`${API}/api/fix/${jobId}/snapshot-zip`, '_blank')
  }

  const beforeScore = result?.total_score ?? 0
  const afterScore  = fixResult?.after_score ?? beforeScore
  const delta       = afterScore - beforeScore

  return (
    <div className="min-h-screen flex flex-col">
      {/* Header */}
      <div className="flex items-center gap-4 px-8 py-5 border-b border-white/5">
        <button onClick={onBack} className="p-2 rounded-lg glass glass-hover text-ink-400 hover:text-white transition-colors">
          <ArrowLeft size={18} />
        </button>
        <div className="flex items-center gap-2">
          <Wrench size={16} className="text-emerald-400" />
          <span className="font-semibold text-white">Fix Implementation</span>
          <span className="text-xs px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 font-mono">Module 3</span>
        </div>
      </div>

      <div className="flex-1 px-6 py-8">
        <div className="max-w-2xl mx-auto space-y-6">

          <div>
            <h1 className="text-2xl font-black text-white mb-1">HTML Fix Implementation</h1>
            <p className="text-ink-400 text-sm">
              Applies all AI-generated optimizations directly to the rendered HTML snapshot — no source code changes required.
            </p>
          </div>

          {/* What will be fixed */}
          <div className="glass rounded-xl p-5">
            <p className="text-xs font-bold text-ink-400 uppercase tracking-widest mb-3">Fixes that will be applied</p>
            <ul className="space-y-2">
              {[
                ['Title tag', optimization?.optimizations?.title ? `→ "${safeString(optimization.optimizations.title).slice(0, 50)}"` : '(will be generated)'],
                ['Meta description', optimization?.optimizations?.meta_description ? `${safeLength(optimization.optimizations.meta_description)} chars` : 'insert/update'],
                ['H1 tag', safeString(optimization?.optimizations?.h1 || 'de-duplicate & optimize')],
                ['Image alt text', 'fill all missing alt attributes'],
                ['Viewport meta', 'insert if missing'],
                ['Canonical tag', 'insert if missing'],
                ['HTML lang', 'set to "en" if missing'],
                ['JSON-LD schema', optimization?.optimizations?.schema_type ? `${safeString(optimization.optimizations.schema_type)} type` : 'if suggested'],
              ].map(([label, val], i) => (
                <li key={i} className="flex items-start gap-2 text-xs">
                  <CheckCircle2 size={13} className="text-emerald-400 shrink-0 mt-0.5" />
                  <span className="text-ink-300 font-medium">{label}</span>
                  <span className="text-ink-500 truncate">{safeString(val)}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* Apply button */}
          {status === 'idle' && (
            <button
              onClick={applyFixes}
              className="w-full flex items-center justify-center gap-3 py-4 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-semibold text-base transition-all hover:shadow-lg hover:shadow-emerald-500/25"
            >
              <Wrench size={20} /> Apply All Fixes
            </button>
          )}

          {/* Applying */}
          {status === 'applying' && (
            <div className="glass rounded-xl p-6 text-center">
              <Loader2 size={32} className="text-emerald-400 animate-spin mx-auto mb-3" />
              <p className="text-white font-semibold mb-1">Applying SEO Fixes…</p>
              <p className="text-ink-400 text-sm">Modifying HTML, running re-analysis, computing scores…</p>
            </div>
          )}

          {/* Error */}
          {status === 'error' && (
            <div className="glass rounded-xl p-4 border border-red-500/30 bg-red-500/5">
              <div className="flex items-center gap-2 mb-1">
                <XCircle size={16} className="text-red-400" />
                <span className="text-red-400 font-semibold text-sm">Fix Failed</span>
              </div>
              <p className="text-xs text-red-300 font-mono break-all">{error}</p>
              <button onClick={applyFixes} className="mt-3 text-xs px-3 py-1.5 rounded-lg glass glass-hover text-ink-300">Retry</button>
            </div>
          )}

          {/* Results */}
          {status === 'done' && fixResult && (
            <div className="space-y-5 animate-fade-in">

              {/* Score comparison hero */}
              <div className="glass rounded-2xl p-6 border border-emerald-500/20">
                <p className="text-xs font-bold text-ink-400 uppercase tracking-widest mb-4 text-center">SEO Score Comparison</p>
                <div className="flex items-center justify-center gap-6 mb-4">
                  <div className="text-center">
                    <div className="text-4xl font-black text-ink-300">{beforeScore}</div>
                    <div className="text-xs text-ink-500 mt-1">Before</div>
                  </div>
                  <div className={`flex flex-col items-center px-4 py-2 rounded-xl ${delta > 0 ? 'bg-emerald-500/15 text-emerald-400' : 'bg-red-500/15 text-red-400'}`}>
                    <TrendingUp size={20} />
                    <span className="text-lg font-black">{delta > 0 ? '+' : ''}{delta}</span>
                    <span className="text-xs font-medium">points</span>
                  </div>
                  <div className="text-center">
                    <div className={`text-4xl font-black ${delta > 0 ? 'text-emerald-400' : 'text-white'}`}>{afterScore}</div>
                    <div className="text-xs text-ink-500 mt-1">After · Grade {fixResult.grade}</div>
                  </div>
                </div>
                <ScoreBar label="Score" before={beforeScore} after={afterScore} />
              </div>

              {/* Fixes applied */}
              {fixResult.changes_applied?.length > 0 && (
                <div className="glass rounded-xl p-5">
                  <p className="text-xs font-bold text-ink-400 uppercase tracking-widest mb-3">
                    Changes Applied ({fixResult.change_count})
                  </p>
                  <ul className="space-y-2">
                    {fixResult.changes_applied.map((change, i) => (
                      <li key={i} className="flex items-start gap-2 text-xs">
                        <CheckCircle2 size={13} className="text-emerald-400 shrink-0 mt-0.5" />
                        <span className="text-ink-200">{change}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Improvements */}
              {fixResult.improvements?.length > 0 && (
                <div className="glass rounded-xl p-5">
                  <p className="text-xs font-bold text-ink-400 uppercase tracking-widest mb-3">SEO Improvements Validated</p>
                  <ul className="space-y-1.5">
                    {fixResult.improvements.map((imp, i) => (
                      <li key={i} className="flex items-start gap-2 text-xs">
                        <span className="text-emerald-400 font-bold shrink-0">✓</span>
                        <span className="text-ink-300">{imp}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Remaining issues summary */}
              {fixResult.after_counts && (
                <div className="glass rounded-xl p-4">
                  <p className="text-xs font-bold text-ink-400 uppercase tracking-widest mb-2">Remaining Issues After Fix</p>
                  <div className="flex gap-4">
                    {[
                      { label: 'Critical', val: fixResult.after_counts.critical, color: 'text-red-400' },
                      { label: 'Warnings', val: fixResult.after_counts.warning,  color: 'text-amber-400' },
                      { label: 'Info',     val: fixResult.after_counts.info,      color: 'text-blue-400' },
                    ].map(({ label, val, color }) => (
                      <div key={label} className="text-center">
                        <div className={`text-xl font-black ${color}`}>{val}</div>
                        <div className="text-xs text-ink-500">{label}</div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Preview + download + compare */}
              <div className="flex gap-3 flex-wrap">
                <button
                  onClick={() => setPreview(p => !p)}
                  className="flex items-center justify-center gap-2 px-4 py-3.5 rounded-xl glass glass-hover text-ink-200 font-medium transition-all"
                >
                  {showPreview ? <EyeOff size={16} /> : <Eye size={16} />}
                  {showPreview ? 'Hide Preview' : 'Preview'}
                </button>
                <button
                  onClick={downloadFixed}
                  className="flex-1 flex items-center justify-center gap-2 py-3.5 rounded-xl bg-brand-500 hover:bg-brand-600 text-white font-semibold transition-all hover:shadow-lg hover:shadow-brand-500/25"
                >
                  <Download size={16} /> Download HTML
                </button>
                <button
                  onClick={downloadSnapshotZip}
                  className="flex-1 flex items-center justify-center gap-2 py-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold transition-all hover:shadow-lg hover:shadow-emerald-500/25"
                >
                  <Download size={16} /> Download Full Snapshot ZIP
                </button>
                {onCompare && (
                  <button
                    onClick={onCompare}
                    className="flex items-center justify-center gap-2 px-4 py-3.5 rounded-xl bg-purple-500/20 hover:bg-purple-500/30 border border-purple-500/30 text-purple-300 font-medium transition-all"
                  >
                    <ArrowRightLeft size={16} /> Full Compare View →
                  </button>
                )}
              </div>

              {/* Preview iframe */}
              {showPreview && (
                <div className="rounded-xl overflow-hidden border border-white/10 animate-fade-in">
                  <div className="bg-white/5 px-4 py-2 flex items-center gap-2">
                    <Eye size={13} className="text-ink-500" />
                    <span className="text-xs text-ink-400">Preview — Fixed HTML (offline rendering)</span>
                  </div>
                  <iframe
                    src={`${API}/api/fix/${jobId}/preview`}
                    className="w-full h-96 border-0 bg-white"
                    title="Fixed page preview"
                    sandbox="allow-same-origin"
                  />
                </div>
              )}
            </div>
          )}

        </div>
      </div>
    </div>
  )
}
