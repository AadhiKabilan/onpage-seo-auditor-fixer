import { useState, useEffect } from 'react'
import {
  ArrowLeft, Brain, Sparkles, CheckCircle2, Loader2, XCircle,
  AlertTriangle, Lightbulb, Zap, Target, FileCode2, ChevronDown, ChevronUp,
  Download, BarChart3, Wifi, WifiOff
} from 'lucide-react'

const API = import.meta.env.VITE_API_URL || ''

const safeString = (val) => typeof val === 'object' ? JSON.stringify(val) : String(val || '');
const safeLength = (val) => typeof val === 'string' ? val.length : 0;

const AGENT_STEPS = [
  { id: 'issue_interpreter', label: 'Issue Interpreter', desc: 'Reading audit data and identifying root causes of poor SEO performance', icon: '🔍', color: 'blue' },
  { id: 'priority_planner', label: 'Priority Planner', desc: 'Ranking issues by SEO impact and urgency — critical first', icon: '📊', color: 'amber' },
  { id: 'optimization_generator', label: 'Optimization Generator', desc: 'Writing improved title, meta description, H1, keywords, and schema suggestions', icon: '✍️', color: 'emerald' },
  { id: 'strategy_planner', label: 'Strategy Planner', desc: 'Assembling a prioritized structured action plan from all agent outputs', icon: '🗺️', color: 'purple' },
]

const AGENT_COLORS = {
  blue: { ring: 'border-blue-500/40 bg-blue-500/5', text: 'text-blue-400', badge: 'bg-blue-500/20 text-blue-300' },
  amber: { ring: 'border-amber-500/40 bg-amber-500/5', text: 'text-amber-400', badge: 'bg-amber-500/20 text-amber-300' },
  emerald: { ring: 'border-emerald-500/40 bg-emerald-500/5', text: 'text-emerald-400', badge: 'bg-emerald-500/20 text-emerald-300' },
  purple: { ring: 'border-purple-500/40 bg-purple-500/5', text: 'text-purple-400', badge: 'bg-purple-500/20 text-purple-300' },
}

function AgentCard({ agent, status, idx, outcome }) {
  const ac = AGENT_COLORS[agent.color] || AGENT_COLORS.blue
  const isDone = status === 'done'
  const isRunning = status === 'running'
  const [outcomeOpen, setOutcomeOpen] = useState(true)

  const sampleItems = outcome?.sample_items || []
  const summaryText = outcome?.executive_summary || outcome?.output || ''

  return (
    <div className={`rounded-xl border transition-all duration-500 overflow-hidden
      ${isRunning ? `ring-1 ${ac.ring}` : isDone ? 'border-emerald-500/20' : 'border-white/5 opacity-50'}`}
    >
      <div className="flex items-center gap-3 px-4 py-3">
        <div className={`w-8 h-8 rounded-lg flex items-center justify-center text-base shrink-0
          ${isDone ? 'bg-emerald-500/20' : isRunning ? 'bg-white/10' : 'bg-white/5'}`}>
          {isDone ? <CheckCircle2 size={16} className="text-emerald-400" />
            : isRunning ? <Loader2 size={16} className={`${ac.text} animate-spin`} />
              : <span className="text-base">{agent.icon}</span>}
        </div>
        <div className="flex-1">
          <div className="flex items-center gap-2">
            <span className={`text-sm font-bold ${isDone ? 'text-emerald-400' : isRunning ? 'text-white' : 'text-ink-600'}`}>
              Agent {idx + 1}: {agent.label}
            </span>
            {isRunning && <span className={`text-xs px-1.5 py-0.5 rounded-md ${ac.badge} font-medium animate-pulse`}>Processing…</span>}
            {isDone && <span className="text-xs text-emerald-400/60">Complete</span>}
          </div>
          <p className={`text-xs mt-0.5 ${isRunning ? 'text-ink-400' : 'text-ink-600'}`}>{agent.desc}</p>
        </div>
        {isDone && sampleItems.length > 0 && (
          <button onClick={() => setOutcomeOpen(o => !o)} className="text-ink-500 hover:text-white transition-colors">
            {outcomeOpen ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
          </button>
        )}
      </div>

      {/* Agent outcome box — visible when done */}
      {isDone && outcomeOpen && (sampleItems.length > 0 || summaryText) && (
        <div className="px-4 pb-4 border-t border-white/5 pt-3">
          <div className={`rounded-lg px-3 py-2.5 border ${ac.ring}`}>
            <p className="text-xs text-white/60 font-semibold uppercase tracking-widest mb-2">Agent Output</p>
            {sampleItems.length > 0 && (
              <ul className="space-y-1">
                {sampleItems.slice(0, 5).map((item, i) => (
                  <li key={i} className="flex items-start gap-1.5 text-xs text-white">
                    <span className="text-brand-400 mt-0.5 shrink-0">›</span>
                    <span className="leading-relaxed">{typeof item === 'object' ? JSON.stringify(item).slice(0, 100) : String(item).slice(0, 120)}</span>
                  </li>
                ))}
              </ul>
            )}
            {!sampleItems.length && summaryText && (
              <p className="text-xs text-white leading-relaxed">{summaryText.slice(0, 200)}</p>
            )}
            {outcome?.high_count != null && (
              <div className="flex gap-3 mt-2 pt-2 border-t border-white/10">
                <span className="text-xs text-red-400">🔴 High: {outcome.high_count}</span>
                <span className="text-xs text-amber-400">🟡 Med: {outcome.medium_count}</span>
                <span className="text-xs text-blue-400">🔵 Low: {outcome.low_count}</span>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

function PlanCard({ item, idx }) {
  const [open, setOpen] = useState(idx === 0)
  const impactColor = item.impact?.toLowerCase() === 'high' ? 'text-red-400 bg-red-500/15'
    : item.impact?.toLowerCase() === 'medium' ? 'text-amber-400 bg-amber-500/15'
      : 'text-blue-400 bg-blue-500/15'
  const priorityLabel = item.priority_label || item.priority
  const impactScore = item.impact_score ?? null

  return (
    <div className="glass rounded-xl border border-white/5 overflow-hidden">
      <button
        onClick={() => setOpen(o => !o)}
        className="w-full flex items-center gap-3 px-4 py-3 text-left hover:bg-white/3 transition-colors"
      >
        <div className="w-6 h-6 rounded-full bg-brand-500/20 text-brand-300 text-xs font-black flex items-center justify-center shrink-0">
          {item.priority || idx + 1}
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-sm font-semibold text-white">{safeString(item.title || item.issue)}</span>
            {priorityLabel && (
              <span className={`text-xs px-1.5 py-0.5 rounded-md font-bold
                ${priorityLabel === 'High' ? 'bg-red-500/20 text-red-300'
                  : priorityLabel === 'Medium' ? 'bg-amber-500/20 text-amber-300'
                    : 'bg-blue-500/20 text-blue-300'}`}>
                {priorityLabel}
              </span>
            )}
            {item.impact && (
              <span className={`text-xs px-1.5 py-0.5 rounded-md font-medium ${impactColor}`}>{safeString(item.impact)} impact</span>
            )}
            {item.effort && (
              <span className="text-xs px-1.5 py-0.5 rounded-md bg-white/10 text-ink-400 font-medium">{safeString(item.effort)} effort</span>
            )}
          </div>
          {/* Impact score bar */}
          {impactScore != null && (
            <div className="flex items-center gap-2 mt-1.5">
              <div className="flex-1 h-1 rounded-full bg-white/10 overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-amber-500 to-emerald-500 transition-all duration-700"
                  style={{ width: `${impactScore}%` }}
                />
              </div>
              <span className="text-xs text-ink-500 shrink-0">{impactScore}/100</span>
            </div>
          )}
        </div>
        {open ? <ChevronUp size={14} className="text-ink-500 shrink-0" /> : <ChevronDown size={14} className="text-ink-500 shrink-0" />}
      </button>
      {open && (
        <div className="px-4 pb-4 space-y-3 border-t border-white/5 pt-3">
          {item.reason && (
            <div>
              <p className="text-xs font-semibold text-ink-500 uppercase tracking-widest mb-1">Why it matters</p>
              <p className="text-sm text-ink-400 leading-relaxed">{safeString(item.reason)}</p>
            </div>
          )}
          {item.action && (
            <div>
              <p className="text-xs font-semibold text-ink-500 uppercase tracking-widest mb-1">Action</p>
              <p className="text-sm text-ink-300">{safeString(item.action)}</p>
            </div>
          )}
          {item.suggestion && (
            <div>
              <p className="text-xs font-semibold text-ink-500 uppercase tracking-widest mb-1">Suggestion</p>
              <div className="rounded-lg bg-brand-500/8 border border-brand-500/20 px-3 py-2">
                <p className="text-sm text-brand-200 font-medium">{safeString(item.suggestion)}</p>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

export default function OptimizePage({ result, jobId, onBack, onApplyFixes }) {
  const [agentStatus, setAgentStatus] = useState({
    issue_interpreter: 'pending',
    priority_planner: 'pending',
    optimization_generator: 'pending',
    strategy_planner: 'pending',
  })
  const [agentOutcomes, setAgentOutcomes] = useState({}) // per-agent outcome data
  const [optimization, setOptimization] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [started, setStarted] = useState(false)
  const [selectedModel, setSelectedModel] = useState('llama3.2:3b')
  const [llmMode, setLlmMode] = useState('offline')                    // 'offline' | 'online'
  const [onlineModel, setOnlineModel] = useState('z-ai/glm-4.5-air:free')

  const DEMO_AGENT_DELAY = 2000 // 2s per agent visual delay

  const runOptimization = async () => {
    setStarted(true)
    setLoading(true)
    setError('')
    setAgentOutcomes({})
    setAgentStatus({ issue_interpreter: 'pending', priority_planner: 'pending', optimization_generator: 'pending', strategy_planner: 'pending' })

    try {
      const agentOrder = ['issue_interpreter', 'priority_planner', 'optimization_generator', 'strategy_planner']

      // Start the LLM call (long-running)
      const callPromise = fetch(`${API}/api/optimize/${jobId}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: selectedModel,
          llm_mode: llmMode,
          online_model: onlineModel,
        }),
      })

      // Animate agents while waiting — 2s demo delay each
      for (let i = 0; i < agentOrder.length; i++) {
        const agentId = agentOrder[i]
        setAgentStatus(prev => ({ ...prev, [agentId]: 'running' }))
        await new Promise(r => setTimeout(r, Math.max(DEMO_AGENT_DELAY, 1500)))
      }

      const res = await callPromise
      if (!res.ok) {
        const err = await res.json().catch(() => ({}))
        throw new Error(err.detail || 'Optimization request failed')
      }
      const data = await res.json()
      const opt = data.optimization

      // Populate per-agent outcomes from the returned data
      const newOutcomes = {
        issue_interpreter: { sample_items: (opt?.root_causes || '').split('\n').filter(Boolean).slice(0, 5), output: opt?.root_causes },
        priority_planner: { sample_items: (opt?.priority_list || []).slice(0, 5).map(p => `#${p.priority_rank || '?'} [${p.priority}] ${p.issue} — score: ${p.impact_score}`), high_count: (opt?.priority_list || []).filter(p => p.priority === 'High').length, medium_count: (opt?.priority_list || []).filter(p => p.priority === 'Medium').length, low_count: (opt?.priority_list || []).filter(p => p.priority === 'Low').length, count: (opt?.priority_list || []).length },
        optimization_generator: { sample_items: Object.entries(opt?.optimizations || {}).slice(0, 5).map(([k, v]) => `${k}: ${String(v).slice(0, 80)}`) },
        strategy_planner: { sample_items: (opt?.top_quick_wins || []).slice(0, 5), executive_summary: opt?.executive_summary },
      }
      setAgentOutcomes(newOutcomes)

      // Mark all done
      const doneStatus = {}
      agentOrder.forEach(id => { doneStatus[id] = 'done' })
      setAgentStatus(doneStatus)

      setOptimization(opt)
    } catch (e) {
      setError(e.message || 'LLM optimization failed')
      setAgentStatus(prev => {
        const updated = { ...prev }
        Object.keys(updated).forEach(k => { if (updated[k] === 'running') updated[k] = 'pending' })
        return updated
      })
    } finally {
      setLoading(false)
    }
  }

  const exportPlan = () => {
    if (!optimization) return
    const blob = new Blob([JSON.stringify(optimization, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url; a.download = `optimization_plan_${jobId?.slice(0, 8) || 'export'}.json`
    a.click(); URL.revokeObjectURL(url)
  }

  const planItems = optimization?.plan || []
  const opts = optimization?.optimizations || {}

  return (
    <div className="min-h-screen flex flex-col">
      {/* Header */}
      <div className="flex items-center gap-4 px-8 py-5 border-b border-white/5">
        <button onClick={onBack} className="p-2 rounded-lg glass glass-hover text-ink-400 hover:text-white transition-colors">
          <ArrowLeft size={18} />
        </button>
        <div className="flex items-center gap-2">
          <Brain size={16} className="text-purple-400" />
          <span className="font-semibold text-white">AI Optimization Engine</span>
          <span className="text-xs px-2 py-0.5 rounded-full bg-purple-500/20 text-purple-300 font-mono">Module 2</span>
        </div>
      </div>

      <div className="flex-1 px-6 py-8">
        <div className="max-w-2xl mx-auto space-y-6">

          {/* Page header */}
          <div>
            <h1 className="text-2xl font-black text-white mb-1">Agentic LLM Reasoning</h1>
            <p className="text-ink-400 text-sm">
              4 specialised agents interpret your audit results, rank issues, and generate a structured optimization plan — running on a local Ollama LLM.
            </p>
          </div>

          {/* Audit summary */}
          <div className="glass rounded-xl p-4 flex items-center gap-4">
            <div className="text-center shrink-0">
              <div className="text-3xl font-black text-white">{result?.total_score ?? '—'}</div>
              <div className="text-xs text-ink-500">Score</div>
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm text-white font-medium truncate">{result?.url || 'Unknown URL'}</p>
              <p className="text-xs text-ink-500 mt-0.5">
                Grade: <span className="text-white font-bold">{result?.grade}</span> ·{' '}
                {result?.issue_counts?.critical} critical · {result?.issue_counts?.warning} warnings
              </p>
            </div>
          </div>

          {/* Model / provider selector */}
          {!started && (
            <div className="glass rounded-xl p-5 space-y-4">
              {/* Mode toggle */}
              <div>
                <label className="text-xs font-semibold text-ink-400 uppercase tracking-widest block mb-3">AI Provider</label>
                <div className="flex gap-2">
                  <button onClick={() => setLlmMode('offline')}
                    className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold transition-all border
                      ${llmMode === 'offline'
                        ? 'bg-brand-500/20 border-brand-500/50 text-brand-200'
                        : 'glass glass-hover border-white/5 text-ink-400'}`}>
                    <WifiOff size={14} /> Offline (Ollama)
                  </button>
                  <div className={`p-4 rounded-xl border cursor-pointer transition-all ${
                    llmMode === 'online' 
                    ? 'border-emerald-500 bg-emerald-50 text-emerald-900' 
                    : 'border-white/10 bg-black/20 hover:bg-black/30'
                  }`} onClick={() => setLlmMode('online')}>
                    <div className="flex justify-between items-center mb-1">
                      <span className="font-semibold flex items-center gap-2">
                        <Wifi size={14} /> Online (Hugging Face)
                      </span>
                    </div>
                  </div>
                </div>
                <p className="text-xs text-ink-600 mt-2">
                  {llmMode === 'online'
                    ? <span>Uses <span className="text-emerald-400">Hugging Face API</span> — much faster, requires internet</span>
                    : <span>Uses local <span className="text-brand-400">Ollama</span> — private, no internet required</span>}
                </p>
              </div>

              {/* Model list — changes by mode */}
              {llmMode === 'offline' ? (
                <div>
                  <label className="text-xs font-semibold text-ink-400 uppercase tracking-widest block mb-3">Ollama Model</label>
                  <div className="flex gap-2 flex-wrap">
                    {['qwen2.5-coder:7b', 'qwen3-vl:8b', 'llama3.2:3b', 'llama2:7b'].map(m => (
                      <button key={m} onClick={() => setSelectedModel(m)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-mono transition-all
                          ${selectedModel === m ? 'bg-purple-500/30 border border-purple-500/50 text-purple-200' : 'glass glass-hover text-ink-400'}`}
                      >{m}</button>
                    ))}
                  </div>
                  <p className="text-xs text-ink-600 mt-2">Make sure Ollama is running: <code className="text-ink-400">ollama serve</code></p>
                </div>
              ) : (
                <div>
                  <label className="text-xs font-semibold text-ink-400 uppercase tracking-widest block mb-3">Hugging Face Model</label>
                  <div className="flex gap-2 flex-wrap">
                    {[
                      'google/gemma-4-31B-it:fastest',
                      'meta-llama/Llama-3.2-11B-Vision-Instruct'
                    ].map(m => (
                      <button key={m} onClick={() => setOnlineModel(m)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-mono transition-all
                          ${onlineModel === m ? 'bg-emerald-500/30 border border-emerald-500/50 text-emerald-200' : 'glass glass-hover text-ink-400'}`}
                      >{m.split('/').pop()}</button>
                    ))}
                  </div>
                  <p className="text-xs text-ink-600 mt-2">Key loaded from <code className="text-ink-400">HF_TOKEN</code> env var or <code className="text-ink-400">hugging face key.txt</code></p>
                </div>
              )}
            </div>
          )}

          {/* Agent pipeline */}
          <div>
            <h2 className="text-sm font-bold text-ink-300 uppercase tracking-widest mb-3">Reasoning Pipeline</h2>
            <div className="space-y-2">
              {AGENT_STEPS.map((agent, idx) => (
                <AgentCard key={agent.id} agent={agent} status={agentStatus[agent.id]} idx={idx} outcome={agentOutcomes[agent.id]} />
              ))}
            </div>
          </div>

          {/* Start button */}
          {!started && (
            <button
              onClick={runOptimization}
              className="w-full flex items-center justify-center gap-3 py-4 rounded-xl bg-gradient-to-r from-purple-600 to-brand-600 hover:from-purple-500 hover:to-brand-500 text-white font-semibold text-base transition-all hover:shadow-lg hover:shadow-purple-500/25"
            >
              <Sparkles size={20} /> Launch Agent Reasoning Pipeline
            </button>
          )}

          {/* Loading */}
          {loading && (
            <div className="text-center py-4">
              <p className="text-ink-400 text-sm animate-pulse">Agents are reasoning… this may take 30–90 seconds</p>
            </div>
          )}

          {/* Error */}
          {error && (
            <div className="glass rounded-xl p-4 border border-red-500/30 bg-red-500/5">
              <div className="flex items-center gap-2 mb-1">
                <XCircle size={16} className="text-red-400" />
                <span className="text-red-400 font-semibold text-sm">Agent Pipeline Failed</span>
              </div>
              <p className="text-xs text-red-300 font-mono break-all">{error}</p>
              <p className="text-xs text-ink-500 mt-2">Make sure <code>ollama serve</code> is running and the model is installed.</p>
              <button onClick={runOptimization} className="mt-3 text-xs px-3 py-1.5 rounded-lg glass glass-hover text-ink-300">Retry</button>
            </div>
          )}

          {/* Results */}
          {optimization && (
            <div className="space-y-6 animate-fade-in">
              {/* Executive summary */}
              {optimization.executive_summary && (
                <div className="glass rounded-xl p-5 border border-purple-500/20">
                  <div className="flex items-center gap-2 mb-3">
                    <Lightbulb size={16} className="text-purple-400" />
                    <span className="text-sm font-bold text-white">Executive Summary</span>
                  </div>
                  <p className="text-ink-300 text-sm leading-relaxed">{safeString(optimization.executive_summary)}</p>
                  {optimization.estimated_improvement && (
                    <div className="mt-3 py-2 px-3 rounded-lg bg-emerald-500/10 border border-emerald-500/20">
                      <p className="text-xs text-emerald-300">
                        📈 Estimated improvement: <strong>{safeString(optimization.estimated_improvement)}</strong>
                      </p>
                    </div>
                  )}
                </div>
              )}

              {/* Suggested optimizations */}
              {(opts.title || opts.meta_description || opts.h1) && (
                <div className="glass rounded-xl p-5">
                  <div className="flex items-center gap-2 mb-4">
                    <Target size={16} className="text-emerald-400" />
                    <span className="text-sm font-bold text-white">Generated Optimizations</span>
                  </div>
                  <div className="space-y-3">
                    {opts.title && (
                      <div>
                        <p className="text-xs text-ink-500 font-semibold uppercase tracking-widest mb-1">Optimized Title ({safeLength(opts.title)} chars)</p>
                        <div className="rounded-lg bg-emerald-500/8 border border-emerald-500/20 px-3 py-2">
                          <p className="text-sm text-emerald-200">{safeString(opts.title)}</p>
                        </div>
                      </div>
                    )}
                    {opts.meta_description && (
                      <div>
                        <p className="text-xs text-ink-500 font-semibold uppercase tracking-widest mb-1">Meta Description ({safeLength(opts.meta_description)} chars)</p>
                        <div className="rounded-lg bg-blue-500/8 border border-blue-500/20 px-3 py-2">
                          <p className="text-sm text-blue-200">{safeString(opts.meta_description)}</p>
                        </div>
                      </div>
                    )}
                    {opts.h1 && (
                      <div>
                        <p className="text-xs text-ink-500 font-semibold uppercase tracking-widest mb-1">Suggested H1</p>
                        <div className="rounded-lg bg-amber-500/8 border border-amber-500/20 px-3 py-2">
                          <p className="text-sm text-amber-200 font-medium">{safeString(opts.h1)}</p>
                        </div>
                      </div>
                    )}
                    {opts.keywords?.length > 0 && (
                      <div>
                        <p className="text-xs text-ink-500 font-semibold uppercase tracking-widest mb-1">Keyword Suggestions</p>
                        <div className="flex flex-wrap gap-2">
                          {opts.keywords.map((kw, i) => (
                            <span key={i} className="text-xs px-2.5 py-1 rounded-full bg-purple-500/15 text-purple-300 border border-purple-500/20">{kw}</span>
                          ))}
                        </div>
                      </div>
                    )}
                    {opts.schema_type && (
                      <div>
                        <p className="text-xs text-ink-500 font-semibold uppercase tracking-widest mb-1">Schema Markup</p>
                        <span className="text-xs px-2.5 py-1 rounded-full bg-cyan-500/15 text-cyan-300 border border-cyan-500/20">
                          <FileCode2 size={11} className="inline mr-1" />{safeString(opts.schema_type)}
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Action plan */}
              {planItems.length > 0 && (
                <div>
                  <div className="flex items-center justify-between gap-2 mb-3">
                    <div className="flex items-center gap-2">
                      <Zap size={16} className="text-amber-400" />
                      <span className="text-sm font-bold text-white">Prioritized Action Plan</span>
                      <span className="text-xs text-ink-500">({planItems.length} items)</span>
                    </div>
                    <button
                      onClick={exportPlan}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium glass glass-hover text-ink-300 hover:text-white transition-all"
                    >
                      <Download size={12} /> Export JSON
                    </button>
                  </div>
                  <div className="space-y-2">
                    {planItems.map((item, idx) => (
                      <PlanCard key={idx} item={item} idx={idx} />
                    ))}
                  </div>
                </div>
              )}

              {/* CTA */}
              <button
                onClick={() => onApplyFixes(optimization)}
                className="w-full flex items-center justify-center gap-3 py-4 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-semibold text-base transition-all hover:shadow-lg hover:shadow-emerald-500/25"
              >
                <FileCode2 size={20} /> Apply Fixes to HTML →
              </button>
            </div>
          )}

        </div>
      </div>
    </div>
  )
}
