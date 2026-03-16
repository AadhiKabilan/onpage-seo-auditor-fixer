import { useState, useEffect } from 'react'
import {
    ArrowLeft, BookOpen, BarChart3, Scale, ExternalLink, CheckCircle2,
    AlertTriangle, Info, Target, Award, ChevronDown, ChevronUp
} from 'lucide-react'

const API = import.meta.env.VITE_API_URL || ''

const GRADE_COLORS = {
    'A+': { text: 'text-emerald-400', bg: 'bg-emerald-500/20', border: 'border-emerald-500/30' },
    'A': { text: 'text-emerald-400', bg: 'bg-emerald-500/20', border: 'border-emerald-500/30' },
    'B': { text: 'text-lime-400', bg: 'bg-lime-500/20', border: 'border-lime-500/30' },
    'C': { text: 'text-amber-400', bg: 'bg-amber-500/20', border: 'border-amber-500/30' },
    'D': { text: 'text-orange-400', bg: 'bg-orange-500/20', border: 'border-orange-500/30' },
    'F': { text: 'text-red-400', bg: 'bg-red-500/20', border: 'border-red-500/30' },
}

const IMPORTANCE_COLORS = {
    critical: 'text-red-400 bg-red-500/10 border-red-500/20',
    high: 'text-amber-400 bg-amber-500/10 border-amber-500/20',
    standard: 'text-blue-400 bg-blue-500/10 border-blue-500/20',
}

const SEV_STYLE = {
    critical: { color: 'text-red-400', icon: AlertTriangle },
    warning: { color: 'text-amber-400', icon: AlertTriangle },
    info: { color: 'text-blue-400', icon: Info },
}

const TABS = ['Overview', 'Categories', 'Grade Scale', 'References']

function Skeleton() {
    return (
        <div className="space-y-4 animate-pulse">
            {[...Array(4)].map((_, i) => (
                <div key={i} className="glass rounded-2xl h-24 bg-white/5" />
            ))}
        </div>
    )
}

export default function StandardsPage({ onBack }) {
    const [data, setData] = useState(null)
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState('')
    const [activeTab, setActiveTab] = useState('Overview')
    const [expandedCat, setExpanded] = useState(null)

    useEffect(() => {
        fetch(`${API}/api/standards`)
            .then(r => r.json())
            .then(d => { setData(d); setLoading(false) })
            .catch(e => { setError(e.message); setLoading(false) })
    }, [])

    return (
        <div className="min-h-screen flex flex-col">
            {/* Header */}
            <div className="flex items-center gap-4 px-8 py-5 border-b border-white/5 sticky top-0 z-50 bg-ink-900/80 backdrop-blur-md">
                <button onClick={onBack} className="p-2 rounded-lg glass glass-hover text-ink-400 hover:text-white transition-colors">
                    <ArrowLeft size={18} />
                </button>
                <div className="flex items-center gap-2">
                    <BookOpen size={18} className="text-brand-400" />
                    <span className="font-semibold text-white">Scoring Standards & Methodology</span>
                </div>
                <span className="text-xs px-2 py-0.5 rounded-full bg-brand-500/20 text-brand-300 border border-brand-500/30 font-mono ml-auto">
                    {data?.version || 'v1.0'}
                </span>
            </div>

            {/* Tabs */}
            <div className="border-b border-white/5 bg-ink-900/60 backdrop-blur-md">
                <div className="max-w-5xl mx-auto px-8 flex gap-1 overflow-x-auto">
                    {TABS.map(tab => (
                        <button key={tab} onClick={() => setActiveTab(tab)}
                            className={`px-4 py-3 text-sm font-medium whitespace-nowrap border-b-2 transition-all duration-200
                ${activeTab === tab
                                    ? 'border-brand-500 text-white'
                                    : 'border-transparent text-ink-500 hover:text-ink-300'}`}
                        >
                            {tab}
                        </button>
                    ))}
                </div>
            </div>

            {/* Content */}
            <div className="flex-1 px-8 py-8 max-w-5xl mx-auto w-full">
                {loading && <Skeleton />}
                {error && (
                    <div className="glass rounded-2xl p-8 text-center border border-red-500/20">
                        <AlertTriangle size={32} className="text-red-400 mx-auto mb-3" />
                        <p className="text-red-400 font-medium">{error}</p>
                        <p className="text-ink-500 text-sm mt-2">Make sure the backend is running at {API || 'http://localhost:8000'}</p>
                    </div>
                )}

                {data && activeTab === 'Overview' && (
                    <div className="space-y-6 animate-fade-in">
                        {/* Description */}
                        <div className="glass rounded-2xl p-6">
                            <h2 className="text-white font-bold text-lg mb-2 flex items-center gap-2">
                                <Scale size={18} className="text-brand-400" /> About This Scoring System
                            </h2>
                            <p className="text-ink-300 leading-relaxed">{data.description}</p>
                        </div>

                        {/* Formula card */}
                        <div className="glass rounded-2xl p-6 border border-brand-500/20 bg-brand-500/5">
                            <h2 className="text-white font-bold text-lg mb-4 flex items-center gap-2">
                                <Target size={18} className="text-brand-400" /> Scoring Formula
                            </h2>
                            <div className="space-y-4">
                                <div>
                                    <div className="text-xs text-ink-500 uppercase tracking-wider mb-2">Final Score</div>
                                    <code className="block bg-black/30 rounded-xl p-4 text-brand-200 font-mono text-sm leading-relaxed">
                                        {data.scoring_formula.formula}
                                    </code>
                                </div>
                                <div>
                                    <div className="text-xs text-ink-500 uppercase tracking-wider mb-2">Deduction Per Issue</div>
                                    <code className="block bg-black/30 rounded-xl p-4 text-brand-200 font-mono text-sm leading-relaxed whitespace-pre-wrap">
                                        {data.scoring_formula.deduction_formula}
                                    </code>
                                </div>
                                <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                                    <div className="glass bg-white/5 rounded-xl p-3 text-center">
                                        <div className="text-ink-500 text-xs mb-1">Deduction Base</div>
                                        <div className="text-white font-bold text-lg">{data.scoring_formula.constants.DEDUCTION_BASE}</div>
                                    </div>
                                    {Object.entries(data.scoring_formula.constants.SEV_FACTOR).map(([sev, val]) => {
                                        const s = SEV_STYLE[sev]
                                        return (
                                            <div key={sev} className="glass bg-white/5 rounded-xl p-3 text-center">
                                                <div className={`text-xs mb-1 capitalize ${s.color}`}>{sev} Factor</div>
                                                <div className="text-white font-bold text-lg">{val}×</div>
                                            </div>
                                        )
                                    })}
                                </div>
                            </div>
                        </div>

                        {/* Category weight summary */}
                        <div className="glass rounded-2xl p-6">
                            <h2 className="text-white font-bold text-lg mb-4 flex items-center gap-2">
                                <BarChart3 size={18} className="text-brand-400" /> Category Weights
                            </h2>
                            <div className="space-y-3">
                                {data.categories.map(cat => (
                                    <div key={cat.name} className="flex items-center gap-4">
                                        <div className="w-36 text-ink-300 text-sm font-medium shrink-0">{cat.name}</div>
                                        <div className="flex-1 h-2 rounded-full bg-white/10 overflow-hidden">
                                            <div className="h-full rounded-full bg-brand-400"
                                                style={{ width: `${cat.weight}%` }} />
                                        </div>
                                        <div className="w-10 text-right text-ink-300 text-sm font-mono shrink-0">{cat.weight}%</div>
                                        <span className={`text-xs px-2 py-0.5 rounded-full border shrink-0 capitalize
                      ${IMPORTANCE_COLORS[cat.importance_level] || IMPORTANCE_COLORS.standard}`}>
                                            {cat.importance_level}
                                        </span>
                                    </div>
                                ))}
                            </div>
                        </div>

                        {/* Bonuses */}
                        <div className="glass rounded-2xl p-6">
                            <h2 className="text-white font-bold text-lg mb-4 flex items-center gap-2">
                                <Award size={18} className="text-amber-400" /> Bonus Points
                            </h2>
                            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                                {data.bonuses.map(b => (
                                    <div key={b.id} className="glass bg-white/5 rounded-xl p-3">
                                        <div className="text-emerald-400 font-bold text-sm mb-1">+{b.points} pts</div>
                                        <div className="text-ink-300 text-xs">{b.description}</div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    </div>
                )}

                {data && activeTab === 'Categories' && (
                    <div className="space-y-4 animate-fade-in">
                        {data.categories.map(cat => {
                            const isOpen = expandedCat === cat.name
                            return (
                                <div key={cat.name} className="glass rounded-2xl overflow-hidden">
                                    <button
                                        onClick={() => setExpanded(isOpen ? null : cat.name)}
                                        className="w-full flex items-center gap-4 p-5 text-left hover:bg-white/5 transition-colors"
                                    >
                                        <div className="flex-1">
                                            <div className="flex items-center gap-3 flex-wrap">
                                                <span className="text-white font-semibold">{cat.name}</span>
                                                <span className="text-xs px-2 py-0.5 rounded-full bg-brand-500/20 text-brand-300 border border-brand-500/30 font-mono">
                                                    {cat.weight}% weight
                                                </span>
                                                <span className={`text-xs px-2 py-0.5 rounded-full border capitalize
                          ${IMPORTANCE_COLORS[cat.importance_level] || IMPORTANCE_COLORS.standard}`}>
                                                    {cat.importance_level} ({cat.importance_multiplier}×)
                                                </span>
                                            </div>
                                            <p className="text-ink-400 text-sm mt-1 leading-relaxed">{cat.rationale}</p>
                                        </div>
                                        {isOpen ? <ChevronUp size={16} className="text-ink-500 shrink-0" /> : <ChevronDown size={16} className="text-ink-500 shrink-0" />}
                                    </button>

                                    {isOpen && (
                                        <div className="px-5 pb-5 border-t border-white/10 pt-4 space-y-4">
                                            {/* Checks */}
                                            <div>
                                                <div className="text-xs text-ink-500 uppercase tracking-wider mb-3">Checks in this category</div>
                                                <div className="space-y-2">
                                                    {cat.checks.map(chk => {
                                                        const sv = SEV_STYLE[chk.severity]
                                                        const Icon = sv.icon
                                                        return (
                                                            <div key={chk.id} className="flex items-center gap-3 text-sm">
                                                                <Icon size={13} className={sv.color} />
                                                                <span className="text-ink-200 flex-1">{chk.description}</span>
                                                                <span className={`text-xs ${sv.color} font-mono shrink-0`}>{chk.severity}</span>
                                                                <span className="text-xs text-ink-600 font-mono shrink-0">impact {chk.impact}/10</span>
                                                            </div>
                                                        )
                                                    })}
                                                </div>
                                            </div>
                                            {/* References */}
                                            {cat.references?.length > 0 && (
                                                <div>
                                                    <div className="text-xs text-ink-500 uppercase tracking-wider mb-2">References</div>
                                                    <ul className="space-y-1">
                                                        {cat.references.map((ref, i) => (
                                                            <li key={i} className="text-xs text-ink-400 flex items-center gap-2">
                                                                <CheckCircle2 size={11} className="text-brand-500 shrink-0" />
                                                                {ref}
                                                            </li>
                                                        ))}
                                                    </ul>
                                                </div>
                                            )}
                                        </div>
                                    )}
                                </div>
                            )
                        })}
                    </div>
                )}

                {data && activeTab === 'Grade Scale' && (
                    <div className="space-y-6 animate-fade-in">
                        <div className="glass rounded-2xl p-6">
                            <h2 className="text-white font-bold text-lg mb-2">Grade Scale</h2>
                            <p className="text-ink-400 text-sm mb-6">
                                The normalized weighted sum of all category scores maps to the following grades:
                            </p>
                            <div className="space-y-3">
                                {data.grade_scale.map(g => {
                                    const gc = GRADE_COLORS[g.grade] || GRADE_COLORS['C']
                                    return (
                                        <div key={g.grade} className="flex items-center gap-5">
                                            <div className={`w-12 h-12 rounded-xl flex items-center justify-center font-bold text-xl
                        ${gc.text} ${gc.bg} border ${gc.border} shrink-0`}>
                                                {g.grade}
                                            </div>
                                            <div className="flex-1">
                                                <div className="flex items-center gap-3">
                                                    <span className={`font-semibold ${gc.text}`}>{g.label}</span>
                                                    <span className="text-ink-500 text-sm font-mono">Score: {g.range}</span>
                                                </div>
                                                <div className="h-2 rounded-full bg-white/10 mt-2 overflow-hidden">
                                                    <div className="h-full rounded-full" style={{
                                                        width: `${parseInt(g.range)}%`,
                                                        backgroundColor: g.color,
                                                    }} />
                                                </div>
                                            </div>
                                        </div>
                                    )
                                })}
                            </div>
                        </div>

                        {/* How scores translate */}
                        <div className="glass rounded-2xl p-6 border border-brand-500/20">
                            <h3 className="text-white font-semibold mb-4">How deductions accumulate</h3>
                            <ol className="space-y-3 text-sm text-ink-300">
                                <li className="flex gap-3"><span className="text-brand-400 font-bold shrink-0">1.</span>Each category starts at its full weight (e.g., Content starts at 20 pts).</li>
                                <li className="flex gap-3"><span className="text-brand-400 font-bold shrink-0">2.</span>Each detected issue deducts points proportional to impact (1–10 scale), severity (critical/warning/info), and category importance multiplier.</li>
                                <li className="flex gap-3"><span className="text-brand-400 font-bold shrink-0">3.</span>Category scores floor at 0 — they cannot go negative.</li>
                                <li className="flex gap-3"><span className="text-brand-400 font-bold shrink-0">4.</span>All category earned-points are summed for the raw total.</li>
                                <li className="flex gap-3"><span className="text-brand-400 font-bold shrink-0">5.</span>Bonuses (canonical, OG tags, schema, lang attribute) add up to 2.3 extra points, capped at 100.</li>
                                <li className="flex gap-3"><span className="text-brand-400 font-bold shrink-0">6.</span>The final score maps to a letter grade per the scale above.</li>
                            </ol>
                        </div>
                    </div>
                )}

                {data && activeTab === 'References' && (
                    <div className="space-y-4 animate-fade-in">
                        <p className="text-ink-400 text-sm pb-2">
                            All scoring decisions are backed by peer-reviewed SEO research and official web standards:
                        </p>
                        {data.references.map(ref => (
                            <div key={ref.id} className="glass rounded-2xl p-5 hover:bg-white/5 transition-colors">
                                <div className="flex items-start justify-between gap-4">
                                    <div className="flex-1">
                                        <div className="flex items-center gap-2 mb-1">
                                            <span className="text-white font-semibold text-sm">{ref.name}</span>
                                        </div>
                                        <p className="text-ink-400 text-xs leading-relaxed">{ref.relevance}</p>
                                        <code className="text-ink-600 text-xs font-mono mt-2 block truncate">{ref.url}</code>
                                    </div>
                                    <a href={ref.url} target="_blank" rel="noopener noreferrer"
                                        className="p-2 rounded-lg glass glass-hover text-ink-400 hover:text-brand-300 transition-colors shrink-0">
                                        <ExternalLink size={14} />
                                    </a>
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </div>
        </div>
    )
}
