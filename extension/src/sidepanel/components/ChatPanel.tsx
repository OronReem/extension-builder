import { useState, useRef, useEffect } from 'react'
import FileModal from './FileModal'
import type { ChatMessage } from '../hooks/useGemini'

// Props:
//   messages  — the real conversation history from useGemini
//   isLoading — true while waiting for Gemini to respond
//   onSend    — called when the user submits a prompt

interface ChatPanelProps {
  messages: ChatMessage[]
  isLoading: boolean
  onSend: (prompt: string) => void
}

export default function ChatPanel({ messages, isLoading, onSend }: ChatPanelProps) {
  const [input, setInput] = useState('')
  const [selectedFile, setSelectedFile] = useState<{ name: string; content: string } | null>(null)

  // Auto-scroll to the bottom when new messages arrive
  const bottomRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, isLoading])

  function handleSend() {
    if (!input.trim() || isLoading) return
    onSend(input.trim())
    setInput('')
  }

  // Allow pressing Enter to send (Shift+Enter adds a new line)
  function handleKeyDown(e: React.KeyboardEvent) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      handleSend()
    }
  }

  // Formats a byte count into a human-readable string like "522 B" or "2.1 KB"
  function formatSize(content: string): string {
    const bytes = new TextEncoder().encode(content).length
    if (bytes < 1024) return `${bytes} B`
    return `${(bytes / 1024).toFixed(1)} KB`
  }

  return (
    // No background here — the white card in App.tsx provides it
    <div className="flex flex-col h-full">

      {/* Scrollable message history */}
      <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4 min-h-0">

        {/* Empty state — shown when no messages yet */}
        {messages.length === 0 && !isLoading && (
          <div className="flex flex-col items-center justify-center h-full text-center px-6">
            <p className="text-[#6B7280] text-sm">Describe the extension you want to build</p>
            <p className="text-[#6B7280] text-xs mt-2">e.g. "A dark mode toggler for any website"</p>
          </div>
        )}

        {/* Real messages from useGemini */}
        {messages.map((msg, i) => (
          <div key={i}>
            {msg.role === 'user' ? (
              // User message — right aligned, indigo rounded bubble
              <div className="flex justify-end">
                <div className="bg-slate-700 text-white text-sm rounded-xl px-[18px] py-[12px] max-w-[85%] leading-relaxed">
                  {msg.text}
                </div>
              </div>
            ) : (
              // AI response — left aligned, slate-50 card with border
              <div className="flex flex-col gap-2">
                <div className="bg-white shadow-[0_4px_6px_-1px_rgba(0,0,0,0.08)] rounded-xl px-[18px] py-[12px] max-w-[95%]">
                  {msg.project ? (
                    <div className="flex items-center gap-2">
                      <span className="inline-flex items-center gap-1 bg-emerald-50 text-emerald-700 text-xs font-semibold px-2 py-0.5 rounded-full border border-emerald-200">
                        <svg className="w-3 h-3" viewBox="0 0 20 20" fill="currentColor">
                          <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd"/>
                        </svg>
                        Built
                      </span>
                      <p className="text-gray-900 text-sm font-semibold">{msg.project.name}</p>
                    </div>
                  ) : (
                    <p className="text-gray-900 text-sm font-semibold">{msg.text}</p>
                  )}

                  {/* Description — shown on successful responses */}
                  {msg.description && (
                    <p className="text-gray-500 text-sm mt-1.5 leading-relaxed">{msg.description}</p>
                  )}

                  {/* Error — shown when something went wrong */}
                  {msg.error && (
                    <p className="text-red-500 text-xs mt-1">{msg.error}</p>
                  )}

                  {/* File cards — one per generated file, click to view contents */}
                  {msg.project && (
                    <div className="mt-3 space-y-1.5">
                      {Object.entries(msg.project.files)
                        .filter(([, content]) => content != null)
                        .map(([filename, content]) => (
                          <button
                            key={filename}
                            onClick={() => setSelectedFile({ name: filename, content: content as string })}
                            className="flex items-center justify-between w-full text-left px-3 py-3 bg-white hover:bg-indigo-50 border border-gray-200 hover:border-indigo-200 rounded-lg transition-colors group"
                          >
                            <div className="flex items-center gap-2">
                              <svg className="w-3.5 h-3.5 text-gray-400 group-hover:text-indigo-400 shrink-0" viewBox="0 0 20 20" fill="currentColor">
                                <path fillRule="evenodd" d="M4 4a2 2 0 012-2h4.586A2 2 0 0112 2.586L15.414 6A2 2 0 0116 7.414V16a2 2 0 01-2 2H6a2 2 0 01-2-2V4zm2 6a1 1 0 011-1h6a1 1 0 110 2H7a1 1 0 01-1-1zm1 3a1 1 0 100 2h6a1 1 0 100-2H7z" clipRule="evenodd"/>
                              </svg>
                              <span className="text-gray-700 text-xs font-mono group-hover:text-indigo-700">{filename}</span>
                            </div>
                            <span className="text-gray-400 text-xs shrink-0 ml-2 group-hover:text-indigo-400">
                              {formatSize(content as string)}
                            </span>
                          </button>
                        ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        ))}

        {/* Loading spinner — shown while waiting for Gemini */}
        {isLoading && (
          <div className="flex justify-start">
            <div className="bg-white shadow-[0_4px_6px_-1px_rgba(0,0,0,0.08)] rounded-xl px-4 py-4">
              <div className="flex gap-1 items-center">
                <div className="w-2 h-2 bg-indigo-400 rounded-full animate-bounce [animation-delay:0ms]" />
                <div className="w-2 h-2 bg-indigo-400 rounded-full animate-bounce [animation-delay:150ms]" />
                <div className="w-2 h-2 bg-indigo-400 rounded-full animate-bounce [animation-delay:300ms]" />
              </div>
            </div>
          </div>
        )}

        {/* Invisible element at the bottom — used for auto-scroll */}
        <div ref={bottomRef} />
      </div>

      {/* Input box — detached from edges, white rounded field */}
      <div className="px-5 py-3 border-t border-gray-100 shrink-0">
        <div className="flex items-end gap-2">
          <textarea
            rows={2}
            value={input}
            onChange={e => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            disabled={isLoading}
            placeholder="What would you like your extension to do?"
            className="flex-1 resize-none bg-white text-gray-900 text-sm rounded-xl pl-[15px] pr-3 py-2 placeholder-[#6B7280] border border-gray-200 focus:outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100 transition-colors disabled:opacity-50"
          />
          {/* Solid indigo send button — scaled up, arrow bold and centered */}
          <button
            onClick={handleSend}
            disabled={isLoading || !input.trim()}
            className="w-12 h-12 flex items-center justify-center bg-blue-900 hover:bg-blue-800 rounded-xl transition-colors shrink-0 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <svg xmlns="http://www.w3.org/2000/svg" className="w-[22px] h-[22px] text-white" viewBox="0 0 24 24" fill="currentColor">
              <path d="M2.01 21L23 12 2.01 3 2 10l15 2-15 2z"/>
            </svg>
          </button>
        </div>
      </div>

      {/* File modal — appears when a file card is clicked */}
      {selectedFile && (
        <FileModal
          file={selectedFile}
          onClose={() => setSelectedFile(null)}
        />
      )}
    </div>
  )
}
