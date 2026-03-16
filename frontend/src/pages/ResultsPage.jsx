import { useState } from 'react'
import {
  ArrowLeft, Download, RotateCcw, Home, CheckCircle2,
  AlertTriangle, Info, ChevronDown, ChevronUp, ExternalLink,
  BarChart3, FileText, Tag, Image, Link2, Settings, Database, Cpu,
  Package, BookOpen, Brain
} from 'lucide-react'
import {
  RadialBarChart, RadialBar, ResponsiveContainer,
  BarChart, Bar, XAxis, YAxis, Tooltip, Cell,
  PieChart, Pie, Legend
} from 'recharts'

const API = import.meta.env.VITE_API_URL || ''

const GRADE_CONFIG = {
  'A+': { color: '#10B981', bg: 'bg-emerald-500/20', text: 'text-emerald-400', border: 'border-emerald-500/30', label: 'Excellent' },
  'A': { color: '#10B981', bg: 'bg-emerald-500/20', text: 'text-emerald-400', border: 'border-emerald-500/30', label: 'Great' },
  'B': { color: '#84CC16', bg: 'bg-lime-500/20', text: 'text-lime-400', border: 'border-lime-500/30', label: 'Good' },
  'C': { color: '#F59E0B', bg: 'bg-amber-500/20', text: 'text-amber-400', border: 'border-amber-500/30', label: 'Fair' },
  'D': { color: '#F97316', bg: 'bg-orange-500/20', text: 'text-orange-400', border: 'border-orange-500/30', label: 'Poor' },
  'F': { color: '#EF4444', bg: 'bg-red-500/20', text: 'text-red-400', border: 'border-red-500/30', label: 'Critical' },
}

const SEV_CONFIG = {
  critical: { icon: AlertTriangle, color: '#EF4444', bg: 'bg-red-500/10', text: 'text-red-400', border: 'border-red-500/20', badge: 'badge-critical' },
  warning: { icon: AlertTriangle, color: '#F59E0B', bg: 'bg-amber-500/10', text: 'text-amber-400', border: 'border-amber-500/20', badge: 'badge-warning' },
  info: { icon: Info, color: '#3B82F6', bg: 'bg-blue-500/10', text: 'text-blue-400', border: 'border-blue-500/20', badge: 'badge-info' },
}

const CAT_ICONS = {
  'Title Tag': Tag, 'Meta Description': FileText, 'Headings': BarChart3,
  'Content': FileText, 'Images': Image, 'Links': Link2,
  'Technical': Settings, 'Schema': Database, 'Semantic Relevance': Cpu,
}

const TABS = ['Overview', 'Categories', 'Issues', 'Recommendations', 'Metadata']

export default function ResultsPage({ result, onNewAudit, onHome, onStandards, onOptimize }) {
  const [activeTab, setActiveTab] = useState('Overview')
  const [sevFilter, setSevFilter] = useState('all')
  const [expandedIssue, setExpanded] = useState(null)

  if (!result) return null

  const gc = GRADE_CONFIG[result.grade] || GRADE_CONFIG['C']

  const downloadPdf = () => {
    if (result.pdf_filename) {
      window.open(`${API}/api/report/${result.pdf_filename}`, '_blank')
    }
  }

  const downloadSnapshot = async () => {
    if (!result.job_id) return
    try {
      const res = await fetch(`${API}/api/snapshot/${result.job_id}/download`)
      if (!res.ok) {
        if (res.status === 404) {
          alert('Snapshot is not available for this audit. The page may have blocked automated capture. Try re-running the audit.')
        } else {
          alert(`Snapshot download failed (${res.status}).`)
        }
        return
      }
      // Trigger browser download
      const blob = await res.blob()
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `snapshot_${result.job_id.slice(0, 8)}.zip`
      document.body.appendChild(a)
      a.click()
      document.body.removeChild(a)
      URL.revokeObjectURL(url)
    } catch (e) {
      alert('Snapshot download failed. Make sure the backend is running.')
    }
  }

  const filteredIssues = sevFilter === 'all'
    ? result.issues
    : result.issues.filter(i => i.severity === sevFilter)

  // Chart data
  const catChartData = result.category_scores.map(c => ({
    name: c.name.replace(' ', '\n'), short: c.name.split(' ')[0],
    score: c.pct, grade: c.grade, max: c.max,
    fill: c.pct >= 80 ? '#10B981' : c.pct >= 60 ? '#F59E0B' : '#EF4444'
  }))

  const pieData = [
    { name: 'Critical', value: result.issue_counts.critical, fill: '#EF4444' },
    { name: 'Warning', value: result.issue_counts.warning, fill: '#F59E0B' },
    { name: 'Info', value: result.issue_counts.info, fill: '#3B82F6' },
  ].filter(d => d.value > 0)

  const CustomTooltip = ({ active, payload }) => {
    if (active && payload?.length) {
      const d = payload[0].payload
      return (
        <div className="glass rounded-lg p-3 text-xs border border-white/10">
          <div className="text-white font-semibold">{d.name}</div>
          <div className="text-ink-300">{d.score?.toFixed(1)}% — Grade {d.grade}</div>
        </div>
      )
    }
    return null
  }

  return (
    <div className="min-h-screen flex flex-col">
      {/* Header */}
      <div className="flex items-center justify-between px-6 py-4 border-b border-white/5 sticky top-0 z-50 bg-ink-900/80 backdrop-blur-md">
        <div className="flex items-center gap-3">
          <button onClick={onHome} className="p-2 rounded-lg glass glass-hover text-ink-400 hover:text-white">
            <Home size={16} />
          </button>
          <div className="h-4 w-px bg-white/10" />
          <div className="text-sm font-mono text-ink-400 truncate max-w-xs">
            {result.url}
          </div>
          {result.degradations_applied?.length > 0 && (
            <span className="text-xs px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-400 border border-amber-500/30">
              {result.degradations_applied.length} degradations applied
            </span>
          )}
        </div>
        <div className="flex items-center gap-3">
          {onStandards && (
            <button onClick={onStandards}
              className="flex items-center gap-2 px-3 py-2 rounded-lg glass glass-hover text-ink-400 hover:text-brand-300 text-sm transition-all">
              <BookOpen size={14} /> Standards
            </button>
          )}
          {onOptimize && (
            <button onClick={onOptimize}
              className="flex items-center gap-2 px-3 py-2 rounded-lg bg-purple-500/20 hover:bg-purple-500/30 border border-purple-500/30 text-purple-300 text-sm font-medium transition-all">
              <Brain size={14} /> AI Optimize
            </button>
          )}
          <button onClick={onNewAudit}
            className="flex items-center gap-2 px-3 py-2 rounded-lg glass glass-hover text-ink-300 text-sm">
            <RotateCcw size={14} /> New Audit
          </button>
          {result.job_id && (
            <button onClick={downloadSnapshot}
              className="flex items-center gap-2 px-3 py-2 rounded-lg glass glass-hover text-ink-200 text-sm font-medium transition-all"
              title={result.snapshot_available ? 'Download offline snapshot ZIP' : 'Snapshot — click to check availability'}>
              <Package size={14} /> Snapshot
            </button>
          )}
          {result.pdf_filename && (
            <button onClick={downloadPdf}
              className="flex items-center gap-2 px-3 py-2 rounded-lg bg-brand-500 hover:bg-brand-600 text-white text-sm font-medium transition-all">
              <Download size={14} /> Download PDF
            </button>
          )}
        </div>
      </div>

      {/* Score Hero */}
      <div className="px-6 py-8 border-b border-white/5">
        <div className="max-w-6xl mx-auto flex flex-col md:flex-row items-center gap-8">
          {/* Big score ring */}
          <div className="relative w-36 h-36 shrink-0">
            <svg className="w-full h-full -rotate-90" viewBox="0 0 120 120">
              <circle cx="60" cy="60" r="50" fill="none" stroke="#1E293B" strokeWidth="10" />
              <circle cx="60" cy="60" r="50" fill="none" stroke={gc.color} strokeWidth="10"
                strokeLinecap="round"
                strokeDasharray="314"
                strokeDashoffset={314 - (314 * result.total_score / 100)}
                style={{ transition: 'stroke-dashoffset 1.2s ease' }}
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-3xl font-bold text-white">{result.total_score}</span>
              <span className="text-xs text-ink-500">/ 100</span>
            </div>
          </div>

          {/* Grade + label */}
          <div>
            <div className="flex items-center gap-4 mb-3">
              <span className={`text-5xl font-bold ${gc.text}`}>{result.grade}</span>
              <div>
                <div className="text-white font-semibold text-lg">{gc.label} SEO Health</div>
                <div className="text-ink-500 text-sm">Based on Moz, Backlinko & Google QE Guidelines</div>
              </div>
            </div>
            {/* Issue count badges */}
            <div className="flex flex-wrap gap-2">
              {[['critical', 'Critical'], ['warning', 'Warnings'], ['info', 'Info']].map(([k, l]) => (
                result.issue_counts[k] > 0 && (
                  <span key={k} className={`text-sm px-3 py-1 rounded-full border font-medium ${SEV_CONFIG[k].badge}`}>
                    {result.issue_counts[k]} {l}
                  </span>
                )
              ))}
              {result.issue_counts.total === 0 && (
                <span className="flex items-center gap-1 text-emerald-400 text-sm">
                  <CheckCircle2 size={16} /> No issues found
                </span>
              )}
            </div>
          </div>

          {/* Bonuses */}
          {result.bonuses?.length > 0 && (
            <div className="ml-auto glass rounded-xl p-4 min-w-52">
              <div className="text-xs text-ink-500 mb-2 font-medium uppercase tracking-wider">Bonuses</div>
              {result.bonuses.map(b => (
                <div key={b} className="flex items-center gap-2 text-xs text-emerald-400 mb-1">
                  <CheckCircle2 size={11} /> {b}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Tabs */}
      <div className="border-b border-white/5 sticky top-[61px] z-40 bg-ink-900/80 backdrop-blur-md">
        <div className="max-w-6xl mx-auto px-6 flex gap-1 overflow-x-auto">
          {TABS.map(tab => (
            <button key={tab} onClick={() => setActiveTab(tab)}
              className={`px-4 py-3 text-sm font-medium whitespace-nowrap border-b-2 transition-all duration-200
                ${activeTab === tab
                  ? 'border-brand-500 text-white'
                  : 'border-transparent text-ink-500 hover:text-ink-300'}`}>
              {tab}
            </button>
          ))}
        </div>
      </div>

      {/* Tab content */}
      <div className="flex-1 px-6 py-8 max-w-6xl mx-auto w-full">

        {/* OVERVIEW */}
        {activeTab === 'Overview' && (
          <div className="space-y-6 animate-fade-in">
            {/* Charts row */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Category bar chart */}
              <div className="glass rounded-2xl p-6">
                <h3 className="text-white font-semibold mb-6">Category Scores</h3>
                <ResponsiveContainer width="100%" height={260}>
                  <BarChart data={catChartData} margin={{ left: -20, right: 10, bottom: 30 }}>
                    <XAxis dataKey="short" tick={{ fill: '#64748B', fontSize: 11 }} angle={-35} textAnchor="end" />
                    <YAxis tick={{ fill: '#64748B', fontSize: 11 }} domain={[0, 100]} />
                    <Tooltip content={<CustomTooltip />} />
                    <Bar dataKey="score" radius={[4, 4, 0, 0]}>
                      {catChartData.map((d, i) => <Cell key={i} fill={d.fill} />)}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>

              {/* Issue breakdown pie */}
              <div className="glass rounded-2xl p-6">
                <h3 className="text-white font-semibold mb-6">Issue Breakdown</h3>
                {pieData.length > 0 ? (
                  <ResponsiveContainer width="100%" height={260}>
                    <PieChart>
                      <Pie data={pieData} cx="50%" cy="45%" outerRadius={90}
                        innerRadius={50} dataKey="value" paddingAngle={3}
                        label={({ name, value }) => `${name}: ${value}`}
                        labelLine={{ stroke: '#475569' }}>
                        {pieData.map((d, i) => <Cell key={i} fill={d.fill} />)}
                      </Pie>
                      <Legend formatter={v => <span style={{ color: '#94A3B8', fontSize: 12 }}>{v}</span>} />
                    </PieChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="h-64 flex items-center justify-center">
                    <div className="text-center">
                      <CheckCircle2 size={48} className="text-emerald-400 mx-auto mb-3" />
                      <p className="text-emerald-400 font-medium">No issues detected!</p>
                      <p className="text-ink-500 text-sm">Excellent SEO health</p>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Quick stats */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              {[
                { label: 'Word Count', value: result.fields.word_count, unit: 'words', ok: result.fields.word_count >= 300 },
                { label: 'Images', value: result.fields.images_count, unit: 'total', ok: true },
                { label: 'Missing Alt', value: result.fields.missing_alt_count, unit: 'images', ok: result.fields.missing_alt_count === 0 },
                { label: 'Internal Links', value: result.fields.internal_links_count, unit: 'links', ok: result.fields.internal_links_count > 0 },
              ].map(({ label, value, unit, ok }) => (
                <div key={label} className="glass rounded-xl p-5">
                  <div className={`text-2xl font-bold mb-1 ${ok ? 'text-white' : 'text-amber-400'}`}>{value}</div>
                  <div className="text-xs text-ink-500">{unit}</div>
                  <div className="text-xs font-medium mt-1 text-ink-400">{label}</div>
                </div>
              ))}
            </div>

            {/* Degradations applied */}
            {result.degradations_applied?.length > 0 && (
              <div className="glass rounded-xl p-5 border border-amber-500/20">
                <h4 className="text-amber-400 font-medium text-sm mb-3 flex items-center gap-2">
                  <AlertTriangle size={14} /> SEO Degradations Applied (Demo Mode)
                </h4>
                <div className="flex flex-wrap gap-2">
                  {result.degradations_applied.map(d => (
                    <span key={d} className="text-xs px-2.5 py-1 rounded-full bg-amber-500/10 text-amber-400 border border-amber-500/20 font-mono">
                      {d.replace(/_/g, ' ')}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* CATEGORIES */}
        {activeTab === 'Categories' && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 animate-fade-in">
            {result.category_scores.map(cat => {
              const Icon = CAT_ICONS[cat.name] || BarChart3
              const gc2 = GRADE_CONFIG[cat.grade] || GRADE_CONFIG['C']
              return (
                <div key={cat.name} className="glass rounded-2xl p-5 hover:bg-white/10 transition-all">
                  <div className="flex items-start justify-between mb-4">
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-xl bg-brand-500/20 flex items-center justify-center">
                        <Icon size={16} className="text-brand-400" />
                      </div>
                      <div>
                        <div className="text-white font-medium text-sm">{cat.name}</div>
                        <div className="text-ink-500 text-xs">{cat.issue_count} issue{cat.issue_count !== 1 ? 's' : ''}</div>
                      </div>
                    </div>
                    <span className={`text-lg font-bold ${gc2.text}`}>{cat.grade}</span>
                  </div>
                  {/* Progress bar */}
                  <div className="mb-2">
                    <div className="flex justify-between text-xs text-ink-500 mb-1.5">
                      <span>{cat.pct.toFixed(1)}%</span>
                      <span>{cat.earned.toFixed(1)} / {cat.max} pts</span>
                    </div>
                    <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                      <div className="h-full rounded-full transition-all duration-1000"
                        style={{ width: `${cat.pct}%`, backgroundColor: gc2.color }} />
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        )}

        {/* ISSUES */}
        {activeTab === 'Issues' && (
          <div className="animate-fade-in">
            {/* Filter */}
            <div className="flex gap-2 mb-6 flex-wrap">
              {[['all', 'All Issues'], ['critical', 'Critical'], ['warning', 'Warnings'], ['info', 'Info']].map(([k, l]) => (
                <button key={k} onClick={() => setSevFilter(k)}
                  className={`px-4 py-2 rounded-lg text-sm font-medium transition-all
                    ${sevFilter === k ? 'bg-brand-500 text-white' : 'glass glass-hover text-ink-400'}`}>
                  {l}
                  {k !== 'all' && (
                    <span className="ml-2 text-xs opacity-70">{result.issue_counts[k]}</span>
                  )}
                </button>
              ))}
            </div>

            <div className="space-y-3">
              {filteredIssues.length === 0 && (
                <div className="text-center py-12 text-ink-500">
                  <CheckCircle2 size={32} className="mx-auto mb-3 text-emerald-400" />
                  No {sevFilter !== 'all' ? sevFilter : ''} issues found!
                </div>
              )}
              {filteredIssues.map(issue => {
                const sc = SEV_CONFIG[issue.severity]
                const Icon = sc.icon
                const isOpen = expandedIssue === issue.issue_id
                return (
                  <div key={issue.issue_id} className={`rounded-xl border ${sc.bg} ${sc.border} overflow-hidden`}>
                    <button
                      onClick={() => setExpanded(isOpen ? null : issue.issue_id)}
                      className="w-full flex items-center gap-4 p-4 text-left hover:bg-white/5 transition-colors">
                      <Icon size={16} className={sc.text} />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className={`text-sm font-medium ${sc.text}`}>{issue.description}</span>
                          <span className={`text-xs px-2 py-0.5 rounded-full border font-mono ${sc.badge}`}>
                            {issue.severity}
                          </span>
                          <span className="text-xs px-2 py-0.5 rounded-full bg-white/10 text-ink-400 border border-white/10">
                            {issue.category}
                          </span>
                        </div>
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        <span className="text-xs text-ink-500">Impact: <span className="text-white font-bold">{issue.seo_impact_score}/10</span></span>
                        {isOpen ? <ChevronUp size={14} className="text-ink-500" /> : <ChevronDown size={14} className="text-ink-500" />}
                      </div>
                    </button>
                    {isOpen && (
                      <div className="px-4 pb-4 space-y-3 border-t border-white/10 pt-3">
                        <div>
                          <div className="text-xs text-ink-500 font-medium mb-1 uppercase tracking-wider">Evidence</div>
                          <p className="text-ink-300 text-sm font-mono bg-black/20 rounded-lg p-3 leading-relaxed">{issue.evidence}</p>
                        </div>
                        <div>
                          <div className="text-xs text-ink-500 font-medium mb-1 uppercase tracking-wider">Recommendation</div>
                          <p className="text-ink-200 text-sm leading-relaxed">{issue.recommendation}</p>
                        </div>
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          </div>
        )}

        {/* RECOMMENDATIONS */}
        {activeTab === 'Recommendations' && (
          <div className="space-y-4 animate-fade-in">
            <p className="text-ink-400 text-sm mb-6">
              Top {result.recommendations.length} fixes prioritised by SEO impact. Address critical issues first.
            </p>
            {result.recommendations.map(rec => {
              const sc = SEV_CONFIG[rec.severity]
              const Icon = sc.icon
              return (
                <div key={rec.issue_id} className={`rounded-2xl border ${sc.bg} ${sc.border} p-6`}>
                  <div className="flex items-start gap-4">
                    <div className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 text-sm font-bold text-white`}
                      style={{ backgroundColor: sc.color + '33', color: sc.color }}>
                      {rec.priority}
                    </div>
                    <div className="flex-1">
                      <div className="flex items-center gap-2 flex-wrap mb-2">
                        <span className={`font-semibold ${sc.text}`}>{rec.description}</span>
                        <span className={`text-xs px-2 py-0.5 rounded-full border ${sc.badge}`}>{rec.severity}</span>
                      </div>
                      <div className="grid md:grid-cols-2 gap-4">
                        <div>
                          <div className="text-xs text-ink-500 font-medium mb-1">Evidence</div>
                          <p className="text-ink-300 text-sm font-mono bg-black/20 rounded-lg p-2.5 text-xs leading-relaxed">{rec.evidence}</p>
                        </div>
                        <div>
                          <div className="text-xs text-ink-500 font-medium mb-1">How to Fix</div>
                          <p className="text-ink-200 text-sm leading-relaxed">{rec.recommendation}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-3 mt-3 text-xs text-ink-500">
                        <span>Impact: <span className="text-white font-bold">{rec.seo_impact_score}/10</span></span>
                        <span>·</span>
                        <span>Category: <span className="text-ink-300">{rec.category}</span></span>
                        <span>·</span>
                        <span>ID: <span className="font-mono text-ink-400">{rec.issue_id}</span></span>
                      </div>
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        )}

        {/* METADATA */}
        {activeTab === 'Metadata' && (
          <div className="animate-fade-in space-y-4">
            <div className="glass rounded-2xl overflow-hidden">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-white/10">
                    <th className="text-left px-5 py-3 text-ink-500 font-medium text-xs uppercase tracking-wider w-1/3">Field</th>
                    <th className="text-left px-5 py-3 text-ink-500 font-medium text-xs uppercase tracking-wider">Value</th>
                  </tr>
                </thead>
                <tbody>
                  {[
                    ['Title', result.fields.title],
                    ['Meta Description', result.fields.meta_description],
                    ['Canonical URL', result.fields.canonical_url],
                    ['Lang Attribute', result.fields.lang_attribute],
                    ['Viewport Meta', result.fields.viewport_meta],
                    ['H1 Tags', (result.fields.h1_tags || []).join(', ')],
                    ['H2 Tags', (result.fields.h2_tags || []).slice(0, 3).join(', ')],
                    ['Word Count', result.fields.word_count],
                    ['Images', result.fields.images_count],
                    ['Missing Alt', result.fields.missing_alt_count],
                    ['Internal Links', result.fields.internal_links_count],
                    ['External Links', result.fields.external_links_count],
                    ['Schema Types', (result.fields.schema_markup || []).join(', ')],
                    ['Page Speed', result.fields.page_speed_hint],
                    ['OG Title', result.fields.open_graph?.title],
                    ['OG Description', result.fields.open_graph?.description],
                  ].map(([key, val]) => (
                    <tr key={key} className="border-b border-white/5 hover:bg-white/5 transition-colors">
                      <td className="px-5 py-3 text-ink-400 font-medium text-xs">{key}</td>
                      <td className="px-5 py-3 text-ink-200 text-xs font-mono max-w-xs truncate">
                        {val || <span className="text-ink-700 italic">—</span>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Reasoning */}
            <div className="glass rounded-2xl p-6">
              <h3 className="text-white font-semibold mb-4">Scoring Validation & Reasoning</h3>
              <pre className="text-ink-400 text-xs font-mono leading-relaxed whitespace-pre-wrap">
                {result.validation_reasoning}
              </pre>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}