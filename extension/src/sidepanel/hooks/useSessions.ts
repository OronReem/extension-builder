import { useState, useEffect, useCallback } from 'react'
import type { GeneratedProject } from '../lib/validator'
import type { ChatMessage, GeminiHistoryEntry } from './useGemini'

// A Session is everything needed to fully restore a working state:
// the generated files (project), the AI conversation memory (history),
// and the visible chat messages (messages).
export interface Session {
  id: string
  name: string
  createdAt: number   // set once when first saved, never changed on updates
  updatedAt: number   // updated every time the session is saved
  project: GeneratedProject
  history: GeminiHistoryEntry[]
  messages: ChatMessage[]
}

// All sessions are stored under this single key in chrome.storage.local
const STORAGE_KEY = 'sessions'

export function useSessions() {
  const [sessions, setSessions] = useState<Session[]>([])

  // Load all sessions from storage when the extension first opens
  useEffect(() => {
    chrome.storage.local.get(STORAGE_KEY).then(result => {
      setSessions((result[STORAGE_KEY] as Session[]) ?? [])
    })
  }, [])

  // Saves or updates a session.
  // If a session with the same id already exists, its createdAt is preserved.
  // If it's new, the passed createdAt is used.
  const saveSession = useCallback((session: Session) => {
    setSessions(prev => {
      const existing = prev.find(s => s.id === session.id)
      const finalSession: Session = existing
        ? { ...session, createdAt: existing.createdAt }
        : session
      const updated = existing
        ? prev.map(s => s.id === session.id ? finalSession : s)
        : [...prev, finalSession]
      chrome.storage.local.set({ [STORAGE_KEY]: updated })
      return updated
    })
  }, [])

  // Removes a session permanently
  const deleteSession = useCallback((id: string) => {
    setSessions(prev => {
      const updated = prev.filter(s => s.id !== id)
      chrome.storage.local.set({ [STORAGE_KEY]: updated })
      return updated
    })
  }, [])

  // Updates just the name field of a session
  const renameSession = useCallback((id: string, name: string) => {
    setSessions(prev => {
      const updated = prev.map(s =>
        s.id === id ? { ...s, name, updatedAt: Date.now() } : s
      )
      chrome.storage.local.set({ [STORAGE_KEY]: updated })
      return updated
    })
  }, [])

  return { sessions, saveSession, deleteSession, renameSession }
}
