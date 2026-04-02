import { useState, useCallback } from 'react'
import { VERCEL_PROXY_URL } from '../lib/config'
import { validateProject, type GeneratedProject } from '../lib/validator'

// Represents a single message in the chat
export interface ChatMessage {
  role: 'user' | 'ai'
  text: string
  description?: string
  project?: GeneratedProject  // only present on AI messages that generated an extension
  error?: string              // only present on AI messages that failed
}

// The format Gemini expects for conversation history
export interface GeminiHistoryEntry {
  role: 'user' | 'model'
  parts: { text: string }[]
}

export function useGemini() {
  // Unique ID for the current session — regenerated on every reset/new project
  const [sessionId, setSessionId] = useState<string>(() => crypto.randomUUID())

  // All messages shown in the chat panel
  const [messages, setMessages] = useState<ChatMessage[]>([])

  // The latest successfully generated project (used by PreviewPanel)
  const [currentProject, setCurrentProject] = useState<GeneratedProject | null>(null)

  // True while waiting for Gemini to respond
  const [isLoading, setIsLoading] = useState(false)

  // The full conversation history in Gemini's expected format
  // We keep this separate from `messages` because Gemini needs a specific structure
  const [geminiHistory, setGeminiHistory] = useState<GeminiHistoryEntry[]>([])

  const sendMessage = useCallback(async (prompt: string) => {
    if (!prompt.trim() || isLoading) return

    // Step 1: Add the user's message to the chat immediately
    const userMessage: ChatMessage = { role: 'user', text: prompt }
    setMessages(prev => [...prev, userMessage])
    setIsLoading(true)

    // Step 2: Build the history we'll send to Gemini
    // We send the full conversation so Gemini remembers what it built before
    const historyToSend: GeminiHistoryEntry[] = [
      ...geminiHistory,
      { role: 'user', parts: [{ text: prompt }] }
    ]

    try {
      // Step 3: Call our Vercel proxy
      const response = await fetch(VERCEL_PROXY_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt,
          history: geminiHistory  // send history WITHOUT the current prompt (proxy adds it)
        })
      })

      if (!response.ok) {
        throw new Error(`Server error: ${response.status}`)
      }

      // Step 4: Parse the JSON response
      const data = await response.json()

      // Step 5: Validate the response
      const validation = validateProject(data)
      if (!validation.valid) {
        throw new Error(`Invalid response: ${validation.error}`)
      }

      const project = data as GeneratedProject

      // Step 6: Update the current project (PreviewPanel will re-render automatically)
      setCurrentProject(project)

      // Step 7: Add the AI response to the chat
      const aiMessage: ChatMessage = {
        role: 'ai',
        text: `✅ Built: ${project.name}`,
        description: project.description,
        project
      }
      setMessages(prev => [...prev, aiMessage])

      // Step 8: Update Gemini history with both the user message and AI response
      // This ensures the next request includes this exchange
      setGeminiHistory([
        ...historyToSend,
        { role: 'model', parts: [{ text: JSON.stringify(data) }] }
      ])

    } catch (err) {
      // Show a friendly error message in the chat if something goes wrong
      const errorMessage: ChatMessage = {
        role: 'ai',
        text: '❌ Something went wrong',
        error: err instanceof Error ? err.message : 'Unknown error'
      }
      setMessages(prev => [...prev, errorMessage])
    } finally {
      // Step 9: Always stop the loading spinner, success or failure
      setIsLoading(false)
    }
  }, [isLoading, geminiHistory])

  // Resets everything — used by the "New" button. Generates a fresh session ID.
  const reset = useCallback(() => {
    setSessionId(crypto.randomUUID())
    setMessages([])
    setCurrentProject(null)
    setGeminiHistory([])
    setIsLoading(false)
  }, [])

  // Restores a saved session — called when the user clicks a session in the sidebar
  const loadSession = useCallback((
    id: string,
    msgs: ChatMessage[],
    project: GeneratedProject,
    history: GeminiHistoryEntry[]
  ) => {
    setSessionId(id)
    setMessages(msgs)
    setCurrentProject(project)
    setGeminiHistory(history)
  }, [])

  return { messages, currentProject, isLoading, sendMessage, reset, sessionId, geminiHistory, loadSession }
}
