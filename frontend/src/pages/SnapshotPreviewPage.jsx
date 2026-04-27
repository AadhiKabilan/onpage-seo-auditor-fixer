import { useState, useEffect } from 'react'
import { Monitor, AlertCircle, Loader2 } from 'lucide-react'

const API = import.meta.env.VITE_API_URL || ''

export default function SnapshotPreviewPage() {
  const [jobId, setJobId] = useState(null)
  
  useEffect(() => {
    // Parse it from URL query parameters
    const params = new URLSearchParams(window.location.search)
    const id = params.get('id')
    if (id) {
      setJobId(id)
    } else {
      setJobId('missing')
    }
  }, [])

  if (jobId === 'missing') {
    return (
      <div className="min-h-screen bg-ink-950 flex items-center justify-center">
        <div className="glass rounded-xl p-8 border border-red-500/30 flex flex-col items-center">
          <AlertCircle size={32} className="text-red-400 mb-4" />
          <h1 className="text-xl font-bold text-white mb-2">No Snapshot ID Provided</h1>
          <p className="text-sm text-ink-400">Please provide a valid `?id=` parameter in the URL.</p>
        </div>
      </div>
    )
  }

  if (!jobId) {
    return (
      <div className="min-h-screen bg-ink-950 flex items-center justify-center">
        <Loader2 size={32} className="text-brand-400 animate-spin" />
      </div>
    )
  }

  return (
    <div className="h-screen w-screen bg-black flex flex-col overflow-hidden">
      <div className="h-12 shrink-0 bg-ink-900 border-b border-white/10 flex items-center px-4">
        <div className="flex gap-2">
          <div className="w-3 h-3 rounded-full bg-red-400/80" />
          <div className="w-3 h-3 rounded-full bg-amber-400/80" />
          <div className="w-3 h-3 rounded-full bg-emerald-400/80" />
        </div>
        <div className="ml-4 px-3 py-1 bg-black/40 rounded border border-white/5 text-xs font-mono text-ink-400 flex items-center gap-2">
          <Monitor size={12} className="text-brand-400" /> Snapshot Preview Container
        </div>
        <div className="ml-4 opacity-50 px-3 py-1 bg-black/40 rounded border border-white/5 text-xs font-mono text-ink-400 flex items-center gap-2">
          ID: {jobId}
        </div>
      </div>
      <iframe 
        src={`${API}/api/snapshots/${jobId}/preview/index.html`}
        className="w-full flex-1 bg-white border-none"
        title="Snapshot Preview"
      />
    </div>
  )
}
