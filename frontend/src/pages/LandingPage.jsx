import { Search, Zap, BarChart3, FileText, ArrowRight, CheckCircle, BookOpen, Package, Wand2 } from 'lucide-react'
import logo from '../assets/logo.png'

export default function LandingPage({ onStart, onStandards, onHomeGen }) {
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
    <div className="flex flex-col min-h-screen">
      {/* Nav */}
      <nav className="flex items-center justify-between px-8 py-5 border-b border-white/5">
        <div className="flex items-center gap-3">
          <div className="flex items-center justify-center w-10 h-10 font-bold text-white rounded-lg bg-gradient-to-br from-brand-400 to-brand-600">
            SF
          </div>
          <span className="text-lg font-bold tracking-tight text-white">SEOFIX AI</span>
        </div>
        <div className="flex items-center gap-3">
          {onStandards && (
            <button
              onClick={onStandards}
              className="flex items-center gap-2 px-4 py-2 text-sm font-medium transition-all rounded-lg glass glass-hover text-ink-400 hover:text-brand-300"
            >
              <BookOpen size={14} /> Standards
            </button>
          )}
          {onHomeGen && (
            <button
              onClick={onHomeGen}
              className="flex items-center gap-2 px-4 py-2 text-sm font-medium transition-all rounded-lg glass glass-hover text-ink-400 hover:text-violet-300"
            >
              <Wand2 size={14} /> Generate Homepage
            </button>
          )}
          <button
            onClick={onStart}
            className="flex items-center gap-2 px-4 py-2 text-sm font-medium text-white transition-all duration-200 rounded-lg bg-brand-500 hover:bg-brand-600 hover:shadow-lg hover:shadow-brand-500/25"
          >
            Start Audit <ArrowRight size={14} />
          </button>
        </div>
      </nav>

      {/* Hero */}
      <div className="flex flex-col items-center justify-center flex-1 px-6 py-20 text-center">
        <div className="inline-flex items-center gap-2 px-3 py-1 mb-8 font-mono text-xs rounded-full glass border-brand-500/30 text-brand-400">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse-soft" />
          Intelligent AI-Powered SEO Auditing
        </div>

        <img src={logo} alt="SEOFIX AI Logo" className="mx-auto mb-8 h-60 w-100" />

        <h1 className="max-w-4xl mb-6 text-5xl font-bold leading-tight text-white md:text-7xl">
          Professional SEO Auditing
          <br />
          <span className="text-transparent bg-clip-text bg-gradient-to-r from-brand-400 via-violet-400 to-cyan-400">
            Made Intelligent with AI
          </span>
        </h1>

        <p className="max-w-2xl mb-10 text-lg leading-relaxed text-ink-400 md:text-xl">
          SEOFIX AI crawls your website, detects SEO degradations with advanced semantic analysis,
          and delivers comprehensive audit reports powered by intelligent agents.
        </p>

        <div className="flex flex-col gap-4 sm:flex-row">
          <button
            onClick={onStart}
            className="flex items-center justify-center gap-3 px-8 py-4 rounded-xl bg-brand-500 hover:bg-brand-600 text-white font-semibold text-lg transition-all duration-200 hover:shadow-2xl hover:shadow-brand-500/30 hover:-translate-y-0.5"
          >
            <Search size={20} />
            Start Your Audit
          </button>
          {onHomeGen && (
            <button
              onClick={onHomeGen}
              className="flex items-center justify-center gap-3 px-8 py-4 rounded-xl bg-gradient-to-r from-violet-600/80 to-brand-600/80 hover:from-violet-500/90 hover:to-brand-500/90 text-white font-semibold text-lg transition-all duration-200 hover:shadow-2xl hover:shadow-violet-500/25 hover:-translate-y-0.5 border border-white/10"
            >
              <Wand2 size={20} />
              Generate Homepage
            </button>
          )}
          <a
            href="#how"
            className="flex items-center justify-center gap-2 px-8 py-4 text-lg font-medium rounded-xl glass glass-hover text-ink-300"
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
          <h2 className="mb-4 text-3xl font-bold text-center text-white">How it works</h2>
          <p className="text-center text-ink-400 mb-14">Four steps from URL to professional audit report</p>

          <div className="grid grid-cols-1 gap-6 md:grid-cols-4">
            {steps.map((step, i) => (
              <div key={step.n} className="relative">
                <div className="h-full p-6 transition-all duration-200 glass rounded-2xl hover:bg-white/10">
                  <div className="mb-3 font-mono text-4xl font-bold text-brand-500/30">{step.n}</div>
                  <p className="text-sm leading-relaxed text-ink-200">{step.label}</p>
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
          <h2 className="text-3xl font-bold text-center text-white mb-14">Powerful Features</h2>
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            {features.map(({ icon: Icon, title, desc }) => (
              <div key={title} className="p-6 glass rounded-2xl glass-hover">
                <div className="flex items-center justify-center w-10 h-10 mb-4 rounded-xl bg-brand-500/20">
                  <Icon size={20} className="text-brand-400" />
                </div>
                <h3 className="mb-2 font-semibold text-white">{title}</h3>
                <p className="text-sm leading-relaxed text-ink-400">{desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="px-8 py-6 text-sm text-center border-t border-white/5 text-ink-600">
        SEOFIX AI — Intelligent SEO Auditing Platform
      </footer>
    </div>
  )
}