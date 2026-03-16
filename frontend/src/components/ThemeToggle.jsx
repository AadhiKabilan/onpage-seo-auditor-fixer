import { useState, useEffect } from 'react'
import { Sun, Moon } from 'lucide-react'

/**
 * ThemeToggle — light/dark theme switch.
 * Adds/removes the "theme-light" class on <html>.
 * Persists choice in localStorage.
 */
export default function ThemeToggle() {
  const [isDark, setIsDark] = useState(() => {
    try {
      const stored = localStorage.getItem('seo-theme')
      if (stored) return stored !== 'light'
    } catch { /* ignore */ }
    return true // default dark
  })

  useEffect(() => {
    if (isDark) {
      document.documentElement.classList.remove('theme-light')
    } else {
      document.documentElement.classList.add('theme-light')
    }
    try { localStorage.setItem('seo-theme', isDark ? 'dark' : 'light') } catch { /* ignore */ }
  }, [isDark])

  return (
    <button
      onClick={() => setIsDark(d => !d)}
      title={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
      className="p-2 rounded-lg glass glass-hover text-ink-400 hover:text-white transition-all"
      aria-label="Toggle theme"
    >
      {isDark ? <Sun size={16} /> : <Moon size={16} />}
    </button>
  )
}
