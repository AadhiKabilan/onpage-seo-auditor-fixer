import { useState, useEffect, useRef, useCallback } from 'react'
import { Search, Package, ChevronDown, X, Clock, BarChart3, Upload, CheckCircle2, AlertCircle } from 'lucide-react'

const API = import.meta.env.VITE_API_URL || ''

function useDebounce(value, delay) {
  const [debounced, setDebounced] = useState(value)
  useEffect(() => {
    const id = setTimeout(() => setDebounced(value), delay)
    return () => clearTimeout(id)
  }, [value, delay])
  return debounced
}

function GradeChip({ grade }) {
  const color = !grade ? 'bg-white/10 text-ink-500'
    : grade === 'A' || grade === 'A+' ? 'bg-emerald-500/20 text-emerald-300'
    : grade.startsWith('B') ? 'bg-blue-500/20 text-blue-300'
    : grade.startsWith('C') ? 'bg-amber-500/20 text-amber-300'
    : 'bg-red-500/20 text-red-300'
  return (
    <span className={`text-xs font-bold px-1.5 py-0.5 rounded ${color}`}>
      {grade || '?'}
    </span>
  )
}

/**
 * SnapshotDropdown — searchable list of past audits + ZIP upload button.
 *
 * Props:
 *   onSelectSnapshot(audit_id, snapshot_path) — called when user picks a past audit
 *   onUploadDone(audit_id, snapshot_path)     — called after successful ZIP upload
 */
export default function SnapshotDropdown({ onSelectSnapshot, onUploadDone }) {
  const [open, setOpen]         = useState(false)
  const [search, setSearch]     = useState('')
  const [snapshots, setSnaps]   = useState([])
  const [loading, setLoading]   = useState(false)
  const [uploading, setUploading] = useState(false)
  const [uploadError, setUploadError] = useState('')
  const [uploadOk, setUploadOk] = useState(false)

  const fileRef  = useRef(null)
  const dropRef  = useRef(null)
  const debouncedSearch = useDebounce(search, 300)

  // Close dropdown when clicking outside
  useEffect(() => {
    const handler = (e) => {
      if (dropRef.current && !dropRef.current.contains(e.target)) {
        setOpen(false)
      }
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [])

  // Fetch snapshots when search changes or dropdown opens
  useEffect(() => {
    if (!open) return
    setLoading(true)
    const url = `${API}/api/snapshots?search=${encodeURIComponent(debouncedSearch)}&limit=30`
    fetch(url)
      .then(r => r.json())
      .then(d => setSnaps(d.snapshots || []))
      .catch(() => setSnaps([]))
      .finally(() => setLoading(false))
  }, [open, debouncedSearch])

  const handleSelect = (snap) => {
    setOpen(false)
    onSelectSnapshot?.(snap.audit_id, snap.snapshot_path)
  }

  const handleUpload = async (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    setUploading(true)
    setUploadError('')
    setUploadOk(false)

    const fd = new FormData()
    fd.append('file', file)

    try {
      const res = await fetch(`${API}/api/upload_snapshot`, { method: 'POST', body: fd })
      if (!res.ok) {
        const err = await res.json().catch(() => ({}))
        throw new Error(err.detail || `Upload failed (${res.status})`)
      }
      const data = await res.json()
      setUploadOk(true)
      onUploadDone?.(data.audit_id, data.snapshot_path)
      // Refresh list
      setSearch('')
    } catch (e) {
      setUploadError(e.message)
    } finally {
      setUploading(false)
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  return (
    <div className="relative" ref={dropRef}>
      {/* Trigger row */}
      <div className="flex gap-2">
        {/* Dropdown button */}
        <button
          onClick={() => setOpen(o => !o)}
          className="flex-1 flex items-center gap-2 px-3 py-2.5 rounded-xl glass border border-white/10 hover:border-white/20 text-sm text-ink-400 hover:text-white transition-all text-left"
        >
          <Package size={15} className="shrink-0 text-brand-400" />
          <span className="flex-1 truncate">Load past snapshot…</span>
          <ChevronDown size={14} className={`transition-transform ${open ? 'rotate-180' : ''}`} />
        </button>

        {/* Upload ZIP button */}
        <button
          onClick={() => fileRef.current?.click()}
          disabled={uploading}
          title="Upload a snapshot ZIP"
          className="px-3 py-2.5 rounded-xl glass border border-white/10 hover:border-brand-500/40 text-ink-400 hover:text-brand-300 transition-all disabled:opacity-50"
        >
          {uploading
            ? <div className="w-4 h-4 rounded-full border-2 border-brand-400 border-t-transparent animate-spin" />
            : <Upload size={15} />
          }
        </button>
        <input
          ref={fileRef}
          type="file"
          accept=".zip"
          className="hidden"
          onChange={handleUpload}
        />
      </div>

      {/* Upload feedback */}
      {uploadOk && (
        <div className="flex items-center gap-1.5 mt-1.5 text-xs text-emerald-400">
          <CheckCircle2 size={12} /> Snapshot uploaded successfully
        </div>
      )}
      {uploadError && (
        <div className="flex items-center gap-1.5 mt-1.5 text-xs text-red-400">
          <AlertCircle size={12} /> {uploadError}
        </div>
      )}

      {/* Dropdown panel */}
      {open && (
        <div className="absolute top-full left-0 right-0 z-50 mt-1 glass rounded-xl border border-white/10 shadow-2xl shadow-black/40 overflow-hidden">
          {/* Search input */}
          <div className="flex items-center gap-2 px-3 py-2.5 border-b border-white/10">
            <Search size={14} className="text-ink-500 shrink-0" />
            <input
              autoFocus
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Search by site name or URL…"
              className="flex-1 bg-transparent text-sm text-white placeholder-ink-600 outline-none"
            />
            {search && (
              <button onClick={() => setSearch('')}>
                <X size={13} className="text-ink-500 hover:text-white" />
              </button>
            )}
          </div>

          {/* Results */}
          <div className="max-h-72 overflow-y-auto">
            {loading && (
              <div className="px-4 py-6 text-center text-xs text-ink-500 animate-pulse">
                Loading snapshots…
              </div>
            )}
            {!loading && snapshots.length === 0 && (
              <div className="px-4 py-6 text-center text-xs text-ink-600">
                {search ? `No snapshots found for "${search}"` : 'No saved snapshots yet. Run an audit with "Save Offline Snapshot" enabled.'}
              </div>
            )}
            {!loading && snapshots.map(snap => (
              <button
                key={snap.audit_id}
                onClick={() => handleSelect(snap)}
                className="w-full flex items-center gap-3 px-4 py-3 hover:bg-white/5 text-left transition-colors border-b border-white/5 last:border-0"
              >
                <div className="w-8 h-8 rounded-lg bg-brand-500/15 flex items-center justify-center shrink-0">
                  <BarChart3 size={14} className="text-brand-400" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-medium text-white truncate">{snap.site_name || snap.site_url || 'Unknown'}</span>
                    <GradeChip grade={snap.grade} />
                    {snap.has_optimized && (
                      <span className="text-xs px-1 py-0.5 rounded bg-purple-500/20 text-purple-300">optimized</span>
                    )}
                  </div>
                  <div className="flex items-center gap-2 mt-0.5">
                    <span className="text-xs text-ink-500 truncate">{snap.site_url}</span>
                    <span className="text-ink-700">·</span>
                    <Clock size={10} className="text-ink-600 shrink-0" />
                    <span className="text-xs text-ink-600 shrink-0">
                      {snap.created_at ? new Date(snap.created_at).toLocaleDateString() : '—'}
                    </span>
                  </div>
                </div>
                {snap.score != null && (
                  <div className="text-right shrink-0">
                    <div className="text-sm font-bold text-white">{snap.score}</div>
                    <div className="text-xs text-ink-600">/ 100</div>
                  </div>
                )}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
