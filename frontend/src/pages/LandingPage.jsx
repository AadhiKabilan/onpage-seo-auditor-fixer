import { Search, Zap, BarChart3, FileText, ArrowRight, CheckCircle, BookOpen, Package } from 'lucide-react'

export default function LandingPage({ onStart, onStandards }) {
  const features = [
    { icon: Search, title: 'Deep Crawler', desc: 'Playwright-powered full JS rendering. Captures what Google actually sees.' },
    { icon: Zap, title: 'Detection Agent', desc: 'Sentence-BERT semantic mismatch detection + 20+ rule-based SEO checks.' },
    { icon: BarChart3, title: 'SEO Scoring', desc: 'Research-based weighted scoring across 9 categories, 0–100 scale.' },
    { icon: FileText, title: 'PDF Reports', desc: 'Professional audit reports with actionable recommendations.' },
    { icon: Package, title: 'Offline Snapshot', desc: 'Downloads a fully-rendered copy of the page with all assets for offline viewing.' },
    { icon: BookOpen, title: 'Scoring Standards', desc: 'Transparent methodology page — every check, weight, and reference documented.' },
  ]

  const steps = [
    { n: '01', label: 'Enter URL or folder path' },
    { n: '02', label: 'Agent crawls & renders the page' },
    { n: '03', label: 'Detection + Semantic analysis' },
    { n: '04', label: 'Scored report + PDF generated' },
  ]

  return (
    <div className="min-h-screen flex flex-col">
      {/* Nav */}
      <nav className="flex items-center justify-between px-8 py-5 border-b border-white/5">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-brand-500 flex items-center justify-center">
            <Search size={16} className="text-white" />
          </div>
          <span className="font-semibold text-white tracking-tight">SEO Auditor</span>
          <span className="text-xs px-2 py-0.5 rounded-full bg-brand-500/20 text-brand-400 border border-brand-500/30 font-mono">
            Module 1
          </span>
        </div>
        <div className="flex items-center gap-3">
          {onStandards && (
            <button
              onClick={onStandards}
              className="flex items-center gap-2 px-4 py-2 rounded-lg glass glass-hover text-ink-400 hover:text-brand-300 text-sm font-medium transition-all"
            >
              <BookOpen size={14} /> Standards
            </button>
          )}
          <button
            onClick={onStart}
            className="flex items-center gap-2 px-4 py-2 rounded-lg bg-brand-500 hover:bg-brand-600 text-white text-sm font-medium transition-all duration-200 hover:shadow-lg hover:shadow-brand-500/25"
          >
            Start Audit <ArrowRight size={14} />
          </button>
        </div>
      </nav>

      {/* Hero */}
      <div className="flex-1 flex flex-col items-center justify-center px-6 py-20 text-center">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full glass border-brand-500/30 text-brand-400 text-xs font-mono mb-8">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse-soft" />
          Agentic AI · Final Year Project
        </div>

        <h1 className="text-5xl md:text-7xl font-bold text-white leading-tight mb-6 max-w-4xl">
          On-Page SEO Auditor
          <br />
          <span className="text-transparent bg-clip-text bg-gradient-to-r from-brand-400 via-violet-400 to-cyan-400">
            Powered by AI Agents
          </span>
        </h1>

        <p className="text-ink-400 text-lg md:text-xl max-w-2xl leading-relaxed mb-10">
          Crawl any website, detect SEO degradations with Sentence-BERT semantic analysis,
          and get a research-based scored audit report — instantly.
        </p>

        <div className="flex flex-col sm:flex-row gap-4">
          <button
            onClick={onStart}
            className="flex items-center justify-center gap-3 px-8 py-4 rounded-xl bg-brand-500 hover:bg-brand-600 text-white font-semibold text-lg transition-all duration-200 hover:shadow-2xl hover:shadow-brand-500/30 hover:-translate-y-0.5"
          >
            <Search size={20} />
            Start Your Audit
          </button>
          <a
            href="#how"
            className="flex items-center justify-center gap-2 px-8 py-4 rounded-xl glass glass-hover text-ink-300 font-medium text-lg"
          >
            How it works
          </a>
        </div>

        {/* Stats row */}
        <div className="flex flex-wrap justify-center gap-8 mt-16">
          {[['20+', 'SEO Checks'], ['9', 'Score Categories'], ['SBERT', 'Semantic AI'], ['PDF', 'Reports']].map(([v, l]) => (
            <div key={l} className="text-center">
              <div className="text-2xl font-bold text-white">{v}</div>
              <div className="text-xs text-ink-500 mt-0.5">{l}</div>
            </div>
          ))}
        </div>
      </div>

      {/* How it works */}
      <section id="how" className="px-8 py-20 border-t border-white/5">
        <div className="max-w-5xl mx-auto">
          <h2 className="text-3xl font-bold text-white text-center mb-4">How it works</h2>
          <p className="text-ink-400 text-center mb-14">Four steps from URL to professional audit report</p>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
            {steps.map((step, i) => (
              <div key={step.n} className="relative">
                <div className="glass rounded-2xl p-6 h-full hover:bg-white/10 transition-all duration-200">
                  <div className="text-4xl font-bold text-brand-500/30 font-mono mb-3">{step.n}</div>
                  <p className="text-ink-200 text-sm leading-relaxed">{step.label}</p>
                </div>
                {i < steps.length - 1 && (
                  <div className="hidden md:block absolute top-1/2 -right-3 w-6 h-0.5 bg-gradient-to-r from-brand-500/50 to-transparent" />
                )}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Features */}
      <section className="px-8 py-20 border-t border-white/5">
        <div className="max-w-5xl mx-auto">
          <h2 className="text-3xl font-bold text-white text-center mb-14">Module 1 Features</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {features.map(({ icon: Icon, title, desc }) => (
              <div key={title} className="glass rounded-2xl p-6 glass-hover">
                <div className="w-10 h-10 rounded-xl bg-brand-500/20 flex items-center justify-center mb-4">
                  <Icon size={20} className="text-brand-400" />
                </div>
                <h3 className="text-white font-semibold mb-2">{title}</h3>
                <p className="text-ink-400 text-sm leading-relaxed">{desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-white/5 px-8 py-6 text-center text-ink-600 text-sm">
        Agentic AI On-Page SEO Auditor · Final Year Project · Module 1
      </footer>
    </div>
  )
}