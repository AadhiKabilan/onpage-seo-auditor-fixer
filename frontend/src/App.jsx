import { useState, useCallback } from 'react'
import LandingPage    from './pages/LandingPage.jsx'
import AuditPage      from './pages/AuditPage.jsx'
import ResultsPage    from './pages/ResultsPage.jsx'
import StandardsPage  from './pages/StandardsPage.jsx'
import OptimizePage   from './pages/OptimizePage.jsx'
import FixPage        from './pages/FixPage.jsx'
import CompareView    from './pages/CompareView.jsx'
import HomeGeneratorPage from './pages/HomeGeneratorPage.jsx'
import SnapshotPreviewPage from './pages/SnapshotPreviewPage.jsx'
import ThemeToggle    from './components/ThemeToggle.jsx'

const PAGES = {
  LANDING:   'landing',
  AUDIT:     'audit',
  RESULTS:   'results',
  STANDARDS: 'standards',
  OPTIMIZE:  'optimize',
  FIX:       'fix',
  COMPARE:   'compare',
  HOMEGEN:   'homegen',
}

function ErrorFallback({ error, onReset }) {
  return (
    <div className="min-h-screen bg-ink-900 flex items-center justify-center px-6">
      <div className="max-w-md w-full glass rounded-2xl p-8 border border-red-500/20 text-center">
        <div className="w-14 h-14 rounded-full bg-red-500/20 flex items-center justify-center mx-auto mb-4">
          <span className="text-2xl">⚠️</span>
        </div>
        <h2 className="text-white text-xl font-bold mb-2">Something went wrong</h2>
        <p className="text-ink-400 text-sm mb-6 font-mono break-words">{error}</p>
        <button onClick={onReset} className="px-6 py-3 rounded-xl bg-brand-500 hover:bg-brand-600 text-white font-medium transition-all">
          Go back to Home
        </button>
      </div>
    </div>
  )
}

export default function App() {
  const [page, setPage]               = useState(PAGES.LANDING)
  const [auditResult, setAuditResult] = useState(null)
  const [auditJobId, setAuditJobId]   = useState(null)
  const [optimization, setOptimization] = useState(null)
  const [appError, setAppError]       = useState(null)

  const goToAudit = useCallback(() => {
    setAppError(null)
    setPage(PAGES.AUDIT)
  }, [])

  const goToResults = useCallback((result) => {
    if (!result) { setAppError('No audit result received.'); setPage(PAGES.LANDING); return }
    setAuditResult(result)
    setAuditJobId(result.job_id)
    setPage(PAGES.RESULTS)
  }, [])

  const goHome = useCallback(() => {
    setPage(PAGES.LANDING); setAuditResult(null); setAuditJobId(null)
    setOptimization(null); setAppError(null)
  }, [])

  const goToOptimize = useCallback(() => {
    setPage(PAGES.OPTIMIZE)
  }, [])

  const goToFix = useCallback((optPlan) => {
    setOptimization(optPlan)
    setPage(PAGES.FIX)
  }, [])

  const goToStandards = useCallback(() => setPage(PAGES.STANDARDS), [])
  const goToCompare   = useCallback(() => setPage(PAGES.COMPARE), [])
  const goToHomeGen   = useCallback(() => setPage(PAGES.HOMEGEN), [])
  
  const handleReaudit = useCallback((snapshotPath) => {
    // Navigate back to the audit progress view directly
    setAppError(null)
    setPage(PAGES.AUDIT)
    // We pass this context via state down to AuditPage, but AuditPage might need to just read it,
    // or we can push it to localStorage / some other global state.
    // Let's pass it via an object that we set here.
    window.sessionStorage.setItem('reaudit_snapshot', snapshotPath)
  }, [])

  if (window.location.pathname === '/snapshot-preview') {
    return <SnapshotPreviewPage />
  }

  if (appError) return <ErrorFallback error={appError} onReset={goHome} />

  return (
    <div className="min-h-screen bg-mesh font-body">
      {/* Global header with theme toggle — shown on all non-landing pages */}
      {page !== PAGES.LANDING && (
        <div className="absolute top-4 right-4 z-50">
          <ThemeToggle />
        </div>
      )}

      {page === PAGES.LANDING && (
        <LandingPage onStart={goToAudit} onStandards={goToStandards} onHomeGen={goToHomeGen} />
      )}
      {page === PAGES.AUDIT && (
        <AuditPage onResult={goToResults} onBack={goHome} onError={err => setAppError(err)} />
      )}
      {page === PAGES.RESULTS && auditResult && (
        <ResultsPage
          result={auditResult}
          onNewAudit={() => { setPage(PAGES.AUDIT) }}
          onHome={goHome}
          onStandards={goToStandards}
          onOptimize={goToOptimize}
        />
      )}
      {page === PAGES.STANDARDS && (
        <StandardsPage onBack={() => setPage(auditResult ? PAGES.RESULTS : PAGES.LANDING)} />
      )}
      {page === PAGES.OPTIMIZE && auditResult && (
        <OptimizePage
          result={auditResult}
          jobId={auditJobId}
          onBack={() => setPage(PAGES.RESULTS)}
          onApplyFixes={goToFix}
        />
      )}
      {page === PAGES.FIX && auditResult && (
        <FixPage
          result={auditResult}
          jobId={auditJobId}
          optimization={optimization}
          onBack={() => setPage(PAGES.OPTIMIZE)}
          onCompare={goToCompare}
          onReaudit={handleReaudit}
        />
      )}
      {page === PAGES.COMPARE && auditJobId && (
        <CompareView
          jobId={auditJobId}
          onBack={() => setPage(PAGES.FIX)}
        />
      )}
      {page === PAGES.HOMEGEN && (
        <HomeGeneratorPage onBack={goHome} />
      )}
    </div>
  )
}