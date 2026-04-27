import { useState, useRef, useEffect } from 'react'
import {
  Wand2, Building2, MapPin, Users, Tag, Palette, CheckCircle2,
  Loader2, Globe, FileText, Monitor, AlertCircle, RefreshCw, ArrowLeft, Download
} from 'lucide-react'

const API = import.meta.env.VITE_API_URL || ''

const TONES = [
  { id: 'professional', label: 'Professional', emoji: '💼', desc: 'Formal, trustworthy' },
  { id: 'friendly', label: 'Friendly', emoji: '😊', desc: 'Warm, approachable' },
  { id: 'bold', label: 'Bold', emoji: '⚡', desc: 'Confident, edgy' },
  { id: 'luxurious', label: 'Luxurious', emoji: '✨', desc: 'Elegant, premium' },
]

function TagInput({ value, onChange, placeholder, max = 8 }) {
  const [input, setInput] = useState('')
  const add = (val) => {
    const trimmed = val.trim()
    if (trimmed && !value.includes(trimmed) && value.length < max) {
      onChange([...value, trimmed])
    }
    setInput('')
  }
  const remove = (idx) => onChange(value.filter((_, i) => i !== idx))
  return (
    <div className="glass rounded-xl border border-white/10 p-2 flex flex-wrap gap-2 min-h-[46px]">
      {value.map((tag, i) => (
        <span key={i} className="flex items-center gap-1 px-2.5 py-1 rounded-md bg-brand-500/20 text-brand-300 text-xs font-medium border border-brand-500/30">
          {tag}
          <button type="button" onClick={() => remove(i)} className="ml-1 text-brand-400/80 hover:text-white transition-colors">×</button>
        </span>
      ))}
      {value.length < max && (
        <input
          value={input}
          onChange={e => setInput(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); add(input) } }}
          onBlur={() => input.trim() && add(input)}
          placeholder={value.length === 0 ? placeholder : '+ add more…'}
          className="flex-1 min-w-[120px] bg-transparent text-white text-sm outline-none placeholder-ink-600 px-2"
        />
      )}
    </div>
  )
}

export default function HomeGeneratorPage({ onBack }) {
  const [form, setForm] = useState({
    business_name: '',
    business_type: '',
    location: '',
    services: [],
    target_audience: '',
    primary_keyword: '',
    secondary_keywords: [],
    tone: 'professional'
  })

  const [llmMode, setLlmMode] = useState('online')
  const [selectedModel, setSelectedModel] = useState('llama3.2:3b')
  const [onlineModel, setOnlineModel] = useState('google/gemma-4-31B-it:fastest')

  const [isRunning, setIsRunning] = useState(false)
  const [jobId, setJobId] = useState(null)
  const [error, setError] = useState('')
  const [result, setResult] = useState(null)

  const canSubmit = form.business_name.trim() && form.business_type.trim() && form.target_audience.trim() && form.primary_keyword.trim()

  const startGeneration = async (e) => {
    e.preventDefault()
    if (!canSubmit) return

    setIsRunning(true)
    setError('')
    setJobId(null)
    setResult(null)

    try {
      const res = await fetch(`${API}/api/generate-homepage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...form,
          llm_mode: llmMode,
          model: selectedModel,
          online_model: onlineModel
        })
      })

      if (!res.ok) {
        const err = await res.json()
        throw new Error(err.detail || 'Failed to start generation')
      }

      const data = await res.json()
      setJobId(data.gen_id)
    } catch (e) {
      setError(e.message)
      setIsRunning(false)
    }
  }

  // Polling hook
  useEffect(() => {
    if (!jobId || result || error) return
    let interval = setInterval(async () => {
      try {
        const res = await fetch(`${API}/api/generate-homepage/${jobId}`)
        if (!res.ok) throw new Error('Failed to fetch status')
        const data = await res.json()
        if (data.status === 'error') {
          setError(data.error || 'Generation failed')
          clearInterval(interval)
          setIsRunning(false)
        } else if (data.status === 'done' && data.result) {
          setResult(data.result)
          clearInterval(interval)
          setIsRunning(false)
        }
      } catch (e) {
        console.error(e)
      }
    }, 2000)
    return () => clearInterval(interval)
  }, [jobId, result, error])

  const handleDownload = () => {
    window.location.href = `${API}/api/generate-homepage/${jobId}/download`
  }

  return (
    <div className="flex-1 flex flex-col min-h-screen bg-ink-950 px-4 md:px-8 py-8">
      {/* Header */}
      <div className="max-w-6xl mx-auto w-full mb-8">
        <button
          onClick={onBack}
          className="p-2 rounded-lg glass glass-hover text-ink-400 hover:text-white transition-colors mb-4 flex items-center justify-center border border-white/5"
        >
          <ArrowLeft size={18} />
        </button>
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-brand-500/10 border border-brand-500/20 flex items-center justify-center shadow-lg shadow-brand-500/5">
            <Wand2 size={24} className="text-brand-400" />
          </div>
          <div>
            <h1 className="text-2xl font-black text-white tracking-tight">AI SEO Homepage Generator</h1>
            <p className="text-ink-400 text-sm mt-1">Generate a high-converting, fully customized SEO homepage instantly</p>
          </div>
        </div>
      </div>

      <div className="max-w-6xl mx-auto w-full flex flex-col lg:flex-row gap-8">

        {/* Left Column: Form */}
        <div className="w-full lg:w-[420px] shrink-0 flex flex-col gap-6">
          <form onSubmit={startGeneration} className="glass rounded-2xl p-6 border border-white/5 space-y-6">

            {/* Business Info */}
            <div className="space-y-4">
              <h2 className="text-sm font-bold text-ink-300 uppercase tracking-widest flex items-center gap-2">
                <Building2 size={16} className="text-brand-400" /> Business
              </h2>
              <div className="grid grid-cols-2 gap-3">
                <div className="col-span-2">
                  <input required value={form.business_name} onChange={e => setForm({ ...form, business_name: e.target.value })}
                    placeholder="Business Name *" className="w-full bg-ink-900 border border-white/10 rounded-xl px-4 py-2.5 text-sm text-white" />
                </div>
                <div>
                  <input required value={form.business_type} onChange={e => setForm({ ...form, business_type: e.target.value })}
                    placeholder="Type (e.g. Agency) *" className="w-full bg-ink-900 border border-white/10 rounded-xl px-4 py-2.5 text-sm text-white" />
                </div>
                <div>
                  <input value={form.location} onChange={e => setForm({ ...form, location: e.target.value })}
                    placeholder="Location" className="w-full bg-ink-900 border border-white/10 rounded-xl px-4 py-2.5 text-sm text-white" />
                </div>
              </div>
            </div>

            {/* Audience & Keywords */}
            <div className="space-y-4 pt-4 border-t border-white/5">
              <h2 className="text-sm font-bold text-ink-300 uppercase tracking-widest flex items-center gap-2">
                <Target size={16} className="text-brand-400" /> Market Focus
              </h2>
              <div>
                <input required value={form.target_audience} onChange={e => setForm({ ...form, target_audience: e.target.value })}
                  placeholder="Target Audience *" className="w-full bg-ink-900 border border-white/10 rounded-xl px-4 py-2.5 text-sm text-white mb-3" />
              </div>
              <TagInput value={form.services} onChange={v => setForm({ ...form, services: v })} placeholder="Services (press Enter)" max={4} />

              <div className="grid grid-cols-2 gap-3 mt-3">
                <input required value={form.primary_keyword} onChange={e => setForm({ ...form, primary_keyword: e.target.value })}
                  placeholder="Primary Keyword *" className="w-full bg-ink-900 border border-white/10 rounded-xl px-4 py-2.5 text-sm text-white" />
              </div>
            </div>

            {/* AI Config */}
            <div className="space-y-4 pt-4 border-t border-white/5">
              <h2 className="text-sm font-bold text-ink-300 uppercase tracking-widest flex items-center gap-2">
                <Palette size={16} className="text-brand-400" /> AI Settings
              </h2>
              <div className="grid grid-cols-2 gap-3">
                <select value={llmMode} onChange={e => setLlmMode(e.target.value)}
                  className="w-full bg-ink-900 border border-white/10 rounded-xl px-4 py-2.5 text-sm text-white outline-none">
                  <option value="offline">Offline Mod (Ollama)</option>
                  <option value="online">Online Mode (HF)</option>
                </select>
                <select value={llmMode === 'offline' ? selectedModel : onlineModel}
                  onChange={e => llmMode === 'offline' ? setSelectedModel(e.target.value) : setOnlineModel(e.target.value)}
                  className="w-full bg-ink-900 border border-white/10 rounded-xl px-4 py-2.5 text-sm text-white outline-none truncate">
                  {llmMode === 'offline' ? (
                    <>
                      <option value="qwen2.5-coder:7b">qwen2.5-coder:7b</option>
                      <option value="qwen3-vl:8b">qwen3-vl:8b</option>
                      <option value="llama3.2:3b">llama3.2:3b</option>
                      <option value="llama2:7b">llama2:7b</option>
                    </>
                  ) : (
                    <>
                      <option value="google/gemma-4-31B-it:fastest">gemma-4-31B-it</option>
                      <option value="meta-llama/Llama-3.2-11B-Vision-Instruct">llama-3.2-11b</option>
                    </>
                  )}
                </select>
              </div>

              {/* Theme Radios */}
              <div className="grid grid-cols-2 gap-2 mt-2">
                {TONES.map(t => (
                  <label key={t.id} className={`flex items-center p-2.5 rounded-xl border cursor-pointer transition-colors
                    ${form.tone === t.id ? 'bg-brand-500/20 border-brand-500/40' : 'bg-ink-900 border-white/10 hover:border-white/20'}`}>
                    <input type="radio" className="hidden" checked={form.tone === t.id} onChange={() => setForm({ ...form, tone: t.id })} />
                    <span className="text-base mr-2">{t.emoji}</span>
                    <div className="flex flex-col">
                      <span className={`text-xs font-semibold ${form.tone === t.id ? 'text-brand-300' : 'text-white'}`}>{t.label}</span>
                    </div>
                  </label>
                ))}
              </div>
            </div>

            <button
              type="submit"
              disabled={!canSubmit || isRunning}
              className={`w-full flex items-center justify-center gap-2 py-3.5 rounded-xl text-sm font-semibold transition-all
                ${!canSubmit ? 'bg-white/5 text-ink-500 cursor-not-allowed' : isRunning ? 'bg-brand-500/50 text-white cursor-wait' : 'bg-brand-500 hover:bg-brand-600 text-white shadow-lg shadow-brand-500/20'}`}
            >
              {isRunning ? <><Loader2 size={16} className="animate-spin" /> Generating...</> : <><Wand2 size={16} /> Generate Website</>}
            </button>

            {error && (
              <div className="mt-3 p-3 rounded-lg bg-red-500/10 border border-red-500/20 flex gap-2 w-full text-red-400 text-xs">
                <AlertCircle size={14} className="shrink-0" />
                <span className="break-all">{error}</span>
              </div>
            )}
          </form>
        </div>

        {/* Right Column: Preview Iframe */}
        <div className="flex-1 flex flex-col min-h-[600px]">
          {!result ? (
            <div className="flex-1 glass rounded-2xl border border-white/5 flex flex-col items-center justify-center p-12 text-center relative overflow-hidden">
              <div className="absolute inset-0 bg-grid-white/5 bg-[length:32px_32px]" />
              <div className="relative z-10">
                <div className="w-16 h-16 rounded-full bg-white/5 flex items-center justify-center mx-auto mb-4 border border-white/10">
                  {isRunning ? <Loader2 size={32} className="text-brand-400 animate-spin" /> : <Monitor size={32} className="text-ink-600" />}
                </div>
                <h3 className="text-xl font-bold text-white mb-2">Live Preview Area</h3>
                <p className="text-sm text-ink-400 max-w-sm mx-auto leading-relaxed">
                  {isRunning ? "We are programmatically assembling the layout and running inference to generate perfect homepage copy. Please wait." : "Fill out the business details in the form. Once generated, your perfect SEO-optimized homepage will appear here instantly."}
                </p>
              </div>
            </div>
          ) : (
            <div className="flex-1 flex flex-col h-full bg-black rounded-lg border-2 border-brand-500/30 overflow-hidden shadow-2xl animate-fade-in relative">
              {/* Browser Bar */}
              <div className="h-12 bg-zinc-900 border-b border-white/10 flex items-center px-4 shrink-0">
                <div className="flex gap-1.5 mr-4">
                  <div className="w-3 h-3 rounded-full bg-red-400/80" />
                  <div className="w-3 h-3 rounded-full bg-amber-400/80" />
                  <div className="w-3 h-3 rounded-full bg-emerald-400/80" />
                </div>
                <div className="flex-1 bg-black/50 rounded-md py-1.5 px-3 flex items-center max-w-sm border border-white/5 text-xs text-ink-400 font-mono truncate">
                  <Globe size={12} className="mr-2 opacity-50 shrink-0" />
                  127.0.0.1:8000/api/generate-homepage/{jobId}/preview
                </div>

                <div className="ml-auto">
                  <button
                    onClick={handleDownload}
                    className="flex items-center gap-2 px-4 py-1.5 bg-brand-500 text-white rounded-lg text-sm font-semibold hover:bg-brand-600 transition-colors"
                  >
                    <Download size={14} /> Download HTML
                  </button>
                </div>
              </div>

              {/* Iframe bounds cover the remaining space perfectly */}
              <iframe
                src={`${API}/api/generate-homepage/${jobId}/preview`}
                className="w-full h-full border-none bg-white flex-1"
                title="Generated Homepage Preview"
              />
            </div>
          )}
        </div>

      </div>
    </div>
  )
}

function Target({ size, className }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}><circle cx="12" cy="12" r="10" /><circle cx="12" cy="12" r="6" /><circle cx="12" cy="12" r="2" /></svg>
  )
}
