import { useState, useRef, useEffect } from 'react'
import {
  ArrowLeft, Globe, FolderOpen, Zap, Loader2, CheckCircle2,
  AlertCircle, ChevronRight, ToggleLeft, ToggleRight, Search,
  RefreshCw, ServerCrash, WifiOff, FileBarChart, RotateCcw, Bug
} from 'lucide-react'
import AuditProgress from '../components/AuditProgress'
import SnapshotDropdown from '../components/SnapshotDropdown'

const API = import.meta.env.VITE_API_URL || ''

const WIZARD_STEPS = [
  { id: 1, label: 'Input', desc: 'Enter URL or folder' },
  { id: 2, label: 'Options', desc: 'Configure audit' },
  { id: 3, label: 'Running', desc: 'Agents working…' },
  { id: 4, label: 'Complete', desc: 'Results ready' },
]

function classifyError(message) {
  if (!message) return 'unknown'
  const msg = message.toLowerCase()
  if (msg.includes('failed to fetch') || msg.includes('networkerror') || msg.includes('econnrefused') || msg.includes('load failed')) return 'connection'
  if (msg.includes('folder not found') || msg.includes('no html files') || msg.includes('not a directory')) return 'folder'
  if (msg.includes('timeout') || msg.includes('timed out') || msg.includes('connection timed out')) return 'timeout'
  if (msg.includes('crawl') || msg.includes('playwright') || msg.includes('browser')) return 'crawl'
  return 'backend'
}

const ERROR_HELP = {
  connection: { icon: WifiOff, title: 'Cannot connect to backend', tips: ['Make sure FastAPI is running: uvicorn main:app --reload --port 8000', 'Check that port 8000 is not blocked'] },
  timeout: { icon: Loader2, title: 'Request timed out', tips: ['The site blocked or is too slow after 3 retry attempts', 'Use "Folder Path" mode to audit a saved snapshot instead — no crawling needed', 'Copy the snapshot path from: backend/audited page snapshots/'] },
  crawl: { icon: ServerCrash, title: 'Crawler failed', tips: ['Run: playwright install chromium', 'Switch to Folder Path and paste the snapshot folder path'] },
  folder: { icon: FolderOpen, title: 'Snapshot folder not found', tips: ['Check that the path points to a folder containing index.html', 'Use path: audited page snapshots\\<job-id>_page0', 'Or paste the absolute path like: C:\\...\\module-1\\backend\\audited page snapshots\\...'] },
  backend: { icon: ServerCrash, title: 'Backend error', tips: ['Check the FastAPI terminal for the full traceback', 'pip install -r requirements.txt'] },
  unknown: { icon: AlertCircle, title: 'Something went wrong', tips: ['Check the FastAPI terminal for details and try again.'] },
}

export default function AuditPage({ onResult, onBack }) {
  const [step, setStep] = useState(1)
  const [inputType, setInput] = useState('url')
  const [urlValue, setUrl] = useState('')
  const [folderValue, setFolder] = useState('')
  const [degrade, setDegrade] = useState(false)
  const [degradeCount, setCount] = useState(5)
  const [genPdf, setGenPdf] = useState(true)
  const [genSnapshot, setSnapshot] = useState(true)
  const [debugMode, setDebugMode] = useState(false)

  const [jobId, setJobId] = useState(null)
  const [error, setError] = useState('')
  const [errorType, setErrType] = useState('unknown')
  const [isErrored, setIsErrored] = useState(false)

  // Audit completion state — stores result but does NOT auto-navigate
  const [auditResult, setAuditResult] = useState(null)
  const [auditDone, setAuditDone] = useState(false)

  const pollRef = useRef(null)

  // On mount, check if we're supposed to auto-run a re-audit from a specific snapshot folder
  useEffect(() => {
    const reauditPath = window.sessionStorage.getItem('reaudit_snapshot')
    if (reauditPath) {
      window.sessionStorage.removeItem('reaudit_snapshot')
      setInput('folder')
      setFolder(reauditPath)
      // We must defer the startAudit slightly until state settles, or just pass the arg directly
      setTimeout(() => startAudit(reauditPath), 100)
    }
  }, [])

  const canContinue = inputType === 'url'
    ? urlValue.trim().startsWith('http')
    : folderValue.trim().length > 0

  const isFolder = inputType === 'folder'

  // ── Start audit ─────────────────────────────────────────────────────────────
  const startAudit = async (overrideFolder = null) => {
    clearInterval(pollRef.current)
    setError(''); setErrType('unknown'); setIsErrored(false)
    setJobId(null); setAuditResult(null); setAuditDone(false)
    setStep(3)

    // We determine the active folder whether from state or the override argument
    const activeFolder = overrideFolder || folderValue.trim()

    try {
      const body = {
        url: inputType === 'url' && !overrideFolder ? urlValue.trim() : null,
        folder: (inputType === 'folder' || overrideFolder) ? activeFolder : null,
        degrade,
        degrade_count: degradeCount,
        generate_pdf: genPdf,
        snapshot: genSnapshot && inputType === 'url' && !overrideFolder,
        debug_mode: debugMode,
      }

      const res = await fetch(`${API}/api/audit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })

      if (!res.ok) {
        let detail = 'Server returned an error'
        try { const err = await res.json(); detail = err.detail || detail } catch { }
        throw new Error(detail)
      }

      const data = await res.json()
      setJobId(data.job_id)
    } catch (e) {
      const msg = e.message || 'Failed to start audit'
      setError(msg); setErrType(classifyError(msg)); setIsErrored(true)
    }
  }

  const handleRetry = () => startAudit()
  const handleBackToOptions = () => { clearInterval(pollRef.current); setError(''); setErrType('unknown'); setIsErrored(false); setJobId(null); setStep(2) }

  // Called when AuditProgress reports done — do NOT navigate; store result + show buttons
  const handleAuditDone = (result) => {
    setAuditResult(result)
    setAuditDone(true)
  }

  const handleAuditError = (msg) => {
    let errorMessage = 'An unknown error occurred';
    if (typeof msg === 'string') {
      errorMessage = msg;
    } else if (msg && typeof msg === 'object') {
      errorMessage = msg.message || msg.toString();
      if (errorMessage === '[object Event]' || errorMessage === '[object Object]') {
        errorMessage = 'Connection interrupted or backend error';
      }
    }
    setError(errorMessage);
    setErrType(classifyError(errorMessage));
    setIsErrored(true);
  }

  // Retry the whole audit (from AuditProgress retry button or error panel)
  const handleRetryFromProgress = () => {
    startAudit()
  }

  // Called when user picks a past snapshot from the dropdown
  const handleSelectSnapshot = (auditId, snapshotPath) => {
    setInput('folder')
    setFolder(snapshotPath || auditId)
  }

  // Called after a successful ZIP upload
  const handleUploadDone = (auditId, snapshotPath) => {
    setInput('folder')
    setFolder(snapshotPath || auditId)
  }

  // ── Error panel ─────────────────────────────────────────────────────────────
  const ErrorPanel = () => {
    const cfg = ERROR_HELP[errorType] || ERROR_HELP.unknown
    const Icon = cfg.icon
    return (
      <div className="animate-fade-in">
        <div className="w-16 h-16 rounded-2xl bg-red-500/15 border border-red-500/30 flex items-center justify-center mx-auto mb-5">
          <Icon size={28} className="text-red-400" />
        </div>
        <h3 className="text-white text-xl font-bold text-center mb-2">{cfg.title}</h3>
        <div className="glass rounded-xl p-3 mb-5 text-center">
          <p className="text-red-400 text-xs font-mono break-all leading-relaxed">{error}</p>
        </div>
        <div className="glass rounded-xl p-4 mb-6">
          <p className="text-ink-400 text-xs font-semibold uppercase tracking-wider mb-3">How to fix</p>
          <ul className="space-y-2">
            {cfg.tips.map((tip, i) => (
              <li key={i} className="flex items-start gap-2 text-ink-300 text-sm">
                <span className="text-brand-400 font-bold shrink-0 mt-0.5">→</span>
                <span className="font-mono text-xs leading-relaxed">{tip}</span>
              </li>
            ))}
          </ul>
        </div>
        <div className="flex gap-3">
          <button onClick={handleBackToOptions}
            className="flex-1 flex items-center justify-center gap-2 py-3.5 rounded-xl glass glass-hover text-ink-300 font-medium text-sm transition-all">
            <ArrowLeft size={15} /> Back to Options
          </button>
          <button onClick={handleRetry}
            className="flex-1 flex items-center justify-center gap-2 py-3.5 rounded-xl bg-brand-500 hover:bg-brand-600 text-white font-semibold text-sm transition-all hover:shadow-lg hover:shadow-brand-500/25">
            <RefreshCw size={15} /> Retry Audit
          </button>
        </div>
      </div>
    )
  }

  // ── Render ──────────────────────────────────────────────────────────────────
  return (
    <div className="min-h-screen flex flex-col">

      {/* Header */}
      <div className="flex items-center gap-4 px-8 py-5 border-b border-white/5">
        <button onClick={onBack} className="p-2 rounded-lg glass glass-hover text-ink-400 hover:text-white transition-colors">
          <ArrowLeft size={18} />
        </button>
        <div className="flex items-center gap-2">
          <Search size={16} className="text-brand-400" />
          <span className="font-semibold text-white">New Audit</span>
        </div>
      </div>

      {/* Wizard step indicator */}
      <div className="px-8 py-6 border-b border-white/5">
        <div className="max-w-2xl mx-auto">
          <div className="flex items-center justify-between relative">
            {WIZARD_STEPS.map((s) => (
              <div key={s.id} className="flex flex-col items-center relative z-10">
                <div className={`w-9 h-9 rounded-full flex items-center justify-center text-sm font-bold transition-all duration-300
                  ${isErrored && step === 3 && s.id === 3 ? 'bg-red-500 text-white ring-4 ring-red-500/20'
                    : step > s.id ? 'bg-emerald-500 text-white'
                      : step === s.id ? 'bg-brand-500 text-white ring-4 ring-brand-500/20'
                        : 'glass text-ink-500'}`}
                >
                  {isErrored && s.id === 3 && step === 3
                    ? <AlertCircle size={16} />
                    : step > s.id ? <CheckCircle2 size={18} />
                      : s.id}
                </div>
                <div className="mt-2 text-center">
                  <div className={`text-xs font-medium ${step >= s.id ? 'text-white' : 'text-ink-600'}`}>{s.label}</div>
                  <div className="text-xs text-ink-600 hidden sm:block">
                    {isErrored && s.id === 3 ? 'Error — see below' : s.desc}
                  </div>
                </div>
              </div>
            ))}
            <div className="absolute top-4 left-0 right-0 h-0.5 bg-white/5 z-0">
              <div className="h-full bg-brand-500/50 transition-all duration-500"
                style={{ width: `${((step - 1) / 3) * 100}%` }} />
            </div>
          </div>
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 flex items-start justify-center px-6 py-12">
        <div className="w-full max-w-xl">

          {/* ── Step 1: Input ── */}
          {step === 1 && (
            <div className="animate-fade-in">
              <h2 className="text-2xl font-bold text-white mb-2">What do you want to audit?</h2>
              <p className="text-ink-400 mb-6">Enter a live URL or local folder path containing HTML files.</p>

              {/* Past snapshot selector — separate collapsible section */}
              <details className="mb-6 group" open>
                <summary className="flex items-center gap-2 cursor-pointer list-none select-none">
                  <span className="text-xs font-medium text-ink-400">Load Past Audit / Upload Snapshot</span>
                  <ChevronRight size={12} className="text-ink-600 transition-transform group-open:rotate-90" />
                </summary>
                <div className="mt-2 relative z-20">
                  <SnapshotDropdown
                    onSelectSnapshot={handleSelectSnapshot}
                    onUploadDone={handleUploadDone}
                  />
                </div>
              </details>

              <div className="flex items-center gap-3 mb-5">
                <div className="flex-1 h-px bg-white/10" />
                <span className="text-xs text-ink-600 uppercase tracking-wider">or start new</span>
                <div className="flex-1 h-px bg-white/10" />
              </div>

              <div className="flex gap-3 mb-6">
                {[['url', 'URL', <Globe size={16} />], ['folder', 'Folder Path', <FolderOpen size={16} />]].map(([type, label, icon]) => (
                  <button key={type} onClick={() => setInput(type)}
                    className={`flex-1 flex items-center justify-center gap-2 py-3 rounded-xl border text-sm font-medium transition-all duration-200
                      ${inputType === type
                        ? 'bg-brand-500/20 border-brand-500 text-brand-300'
                        : 'glass border-transparent text-ink-400 hover:text-white hover:border-white/20'}`}>
                    {icon} {label}
                  </button>
                ))}
              </div>

              {inputType === 'url' ? (
                <div>
                  <label className="text-xs font-medium text-ink-400 mb-2 block">Website URL</label>
                  <input
                    type="url" value={urlValue}
                    onChange={e => setUrl(e.target.value)}
                    placeholder="https://example.com"
                    className="w-full px-4 py-3.5 rounded-xl glass border border-white/10 focus:border-brand-500/50 focus:ring-2 focus:ring-brand-500/20 outline-none text-white placeholder-ink-600 font-mono text-sm transition-all"
                    onKeyDown={e => e.key === 'Enter' && canContinue && setStep(2)}
                  />
                  {urlValue && !urlValue.startsWith('http') && (
                    <p className="text-amber-400 text-xs mt-2 flex items-center gap-1">
                      <AlertCircle size={12} /> URL must start with http:// or https://
                    </p>
                  )}
                </div>
              ) : (
                <div>
                  <label className="text-xs font-medium text-ink-400 mb-2 block">Snapshot Folder Path</label>
                  <input
                    type="text" value={folderValue}
                    onChange={e => setFolder(e.target.value)}
                    placeholder="audited page snapshots\98d29960-..._page0"
                    className="w-full px-4 py-3.5 rounded-xl glass border border-white/10 focus:border-brand-500/50 focus:ring-2 focus:ring-brand-500/20 outline-none text-white placeholder-ink-600 font-mono text-sm transition-all"
                  />
                  <p className="text-ink-500 text-xs mt-2 leading-relaxed">
                    Path to a snapshot folder containing <code className="text-ink-300">index.html</code>.
                    Relative to the <strong className="text-ink-400">backend</strong> folder, or paste an absolute path.
                    Example: <code className="text-ink-300 break-all">audited page snapshots\98d29960-8dcf-4774-90d7-d23cba16f6a7_page0</code>
                  </p>
                </div>
              )}

              <button onClick={() => setStep(2)} disabled={!canContinue}
                className="w-full mt-6 flex items-center justify-center gap-2 py-4 rounded-xl bg-brand-500 hover:bg-brand-600 disabled:opacity-40 disabled:cursor-not-allowed text-white font-semibold transition-all duration-200 hover:shadow-lg hover:shadow-brand-500/25">
                Continue <ChevronRight size={18} />
              </button>
            </div>
          )}

          {/* ── Step 2: Options ── */}
          {step === 2 && (
            <div className="animate-fade-in">
              <h2 className="text-2xl font-bold text-white mb-2">Configure Audit</h2>
              <p className="text-ink-400 mb-6">Set options before running your audit.</p>

              <div className="glass rounded-xl p-4 mb-4">
                <div className="text-xs text-ink-500 mb-1">Auditing</div>
                <div className="text-sm text-brand-300 font-mono truncate">
                  {inputType === 'url' ? urlValue : folderValue}
                </div>
              </div>

              {/* Snapshot (URL only) */}
              {!isFolder && (
                <div className="glass rounded-xl p-5 mb-4">
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <span className="text-white font-medium text-sm">Save Offline Snapshot</span>
                      <p className="text-ink-500 text-xs mt-0.5">Downloads a fully-rendered offline copy of the page including all assets.</p>
                    </div>
                    <button onClick={() => setSnapshot(s => !s)} className="mt-0.5 shrink-0">
                      {genSnapshot ? <ToggleRight size={28} className="text-emerald-400" /> : <ToggleLeft size={28} className="text-ink-600" />}
                    </button>
                  </div>
                </div>
              )}

              {/* Degrade toggle */}
              <div className="glass rounded-xl p-5 mb-4">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2 mb-1">
                      <Zap size={16} className="text-amber-400" />
                      <span className="text-white font-medium text-sm">Apply SEO Degradations</span>
                    </div>
                    <p className="text-ink-500 text-xs leading-relaxed">
                      Intentionally degrades SEO before auditing — great for testing and demos.
                    </p>
                  </div>
                  <button onClick={() => setDegrade(d => !d)} className="mt-0.5 shrink-0">
                    {degrade ? <ToggleRight size={28} className="text-amber-400" /> : <ToggleLeft size={28} className="text-ink-600" />}
                  </button>
                </div>
                {degrade && (
                  <div className="mt-4 pt-4 border-t border-white/10">
                    <label className="text-xs text-ink-400 mb-2 block">
                      Random degradations: <span className="text-amber-400 font-bold">{degradeCount}</span>
                    </label>
                    <input type="range" min="1" max="13" value={degradeCount}
                      onChange={e => setCount(Number(e.target.value))}
                      className="w-full accent-amber-400" />
                    <div className="flex justify-between text-xs text-ink-600 mt-1">
                      <span>1 (mild)</span><span>13 (maximum)</span>
                    </div>
                  </div>
                )}
              </div>

              {/* PDF toggle */}
              <div className="glass rounded-xl p-5 mb-4">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <span className="text-white font-medium text-sm">Generate PDF Report</span>
                    <p className="text-ink-500 text-xs mt-0.5">Creates a downloadable professional audit report PDF.</p>
                  </div>
                  <button onClick={() => setGenPdf(g => !g)} className="mt-0.5 shrink-0">
                    {genPdf ? <ToggleRight size={28} className="text-brand-400" /> : <ToggleLeft size={28} className="text-ink-600" />}
                  </button>
                </div>
              </div>

              {/* Debug Mode toggle */}
              <div className="glass rounded-xl p-5 mb-6">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2 mb-1">
                      <Bug size={15} className="text-brand-400" />
                      <span className="text-white font-medium text-sm">Debug Mode</span>
                    </div>
                    <p className="text-ink-500 text-xs leading-relaxed">
                      Reveals rich interim data panels inside each audit step — URL checks, DOM stats, SEO rule results, scoring breakdown and more.
                    </p>
                  </div>
                  <button onClick={() => setDebugMode(d => !d)} className="mt-0.5 shrink-0">
                    {debugMode ? <ToggleRight size={28} className="text-brand-400" /> : <ToggleLeft size={28} className="text-ink-600" />}
                  </button>
                </div>
              </div>

              <div className="flex gap-3">
                <button onClick={() => setStep(1)}
                  className="px-6 py-4 rounded-xl glass glass-hover text-ink-300 font-medium transition-all">Back</button>
                <button onClick={() => startAudit()}
                  className="flex-1 flex items-center justify-center gap-2 py-4 rounded-xl bg-brand-500 hover:bg-brand-600 text-white font-semibold transition-all hover:shadow-lg hover:shadow-brand-500/25">
                  <Search size={18} /> Run Audit
                </button>
              </div>
            </div>
          )}

          {/* ── Step 3: Running / Error / Complete ── */}
          {step === 3 && (
            <div className="animate-fade-in">
              {isErrored ? (
                <ErrorPanel />
              ) : (
                <>
                  <div className="text-center mb-6">
                    <h2 className="text-2xl font-bold text-white mb-1">Audit in Progress</h2>
                    <p className="text-ink-400 text-sm">Each step stays visible with outcome · Usually 30–60s total</p>
                  </div>

                  {/* AuditProgress — ALWAYS mounted once jobId is available */}
                  {jobId ? (
                    <AuditProgress
                      key={jobId}
                      auditId={jobId}
                      demoDelayMs={2000}
                      showDegrade={degrade}
                      debugMode={debugMode}
                      onDone={handleAuditDone}
                      onError={handleAuditError}
                      onRetryAudit={handleRetryFromProgress}
                    />
                  ) : (
                    <div className="flex items-center justify-center gap-3 py-12 text-ink-400">
                      <Loader2 size={20} className="animate-spin text-brand-400" />
                      <span className="text-sm">Starting audit…</span>
                    </div>
                  )}

                  {/* Completion actions — shown BELOW steps once done */}
                  {auditDone && auditResult && (
                    <div className="mt-6 glass rounded-2xl p-6 border border-emerald-500/20 animate-fade-in">
                      <div className="flex items-center gap-3 mb-5">
                        <div className="w-10 h-10 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center">
                          <CheckCircle2 size={20} className="text-emerald-400" />
                        </div>
                        <div>
                          <h3 className="text-white font-bold text-base">Audit Complete!</h3>
                          <p className="text-ink-400 text-xs">All steps finished successfully</p>
                        </div>
                        {auditResult?.total_score != null && (
                          <div className="ml-auto text-right">
                            <div className="text-3xl font-black text-white">{auditResult.total_score}<span className="text-ink-500 text-lg">/100</span></div>
                            <div className={`text-xs font-bold
                              ${auditResult.grade === 'A' || auditResult.grade === 'A+' ? 'text-emerald-400'
                                : auditResult.grade?.startsWith('B') ? 'text-blue-400'
                                  : auditResult.grade?.startsWith('C') ? 'text-amber-400'
                                    : 'text-red-400'}`}
                            >
                              Grade: {auditResult.grade}
                            </div>
                          </div>
                        )}
                      </div>
                      <div className="flex gap-3">
                        <button
                          onClick={() => onResult(auditResult)}
                          className="flex-1 flex items-center justify-center gap-2 py-3.5 rounded-xl bg-brand-500 hover:bg-brand-600 text-white font-semibold transition-all hover:shadow-lg hover:shadow-brand-500/25"
                        >
                          <FileBarChart size={18} /> View Audit Report
                        </button>
                        {genSnapshot && (
                          <button
                            onClick={() => window.open(`/snapshot-preview?id=${jobId}`, '_blank')}
                            className="flex-1 flex items-center justify-center gap-2 py-3.5 rounded-xl border border-brand-500/30 hover:bg-brand-500/10 text-brand-300 font-semibold transition-all"
                          >
                            <Globe size={18} /> Preview
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          )}

        </div>
      </div>
    </div>
  )
}