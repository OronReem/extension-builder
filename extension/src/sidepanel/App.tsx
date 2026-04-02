import { useEffect, useState } from 'react'
import TopBar from './components/TopBar'
import ChatPanel from './components/ChatPanel'
import PreviewPanel from './components/PreviewPanel'
import SessionSidebar from './components/SessionSidebar'
import { useGemini } from './hooks/useGemini'
import { useSessions } from './hooks/useSessions'
import type { Session } from './hooks/useSessions'

// App.tsx is the master layout and the single source of truth for all state.
// It holds useGemini (AI + chat) and useSessions (storage) and connects them.

export default function App() {
  const {
    messages, currentProject, isLoading,
    sendMessage, reset, sessionId, geminiHistory, loadSession
  } = useGemini()

  const { sessions, saveSession, deleteSession, renameSession } = useSessions()

  // Controls whether the session history sidebar is visible
  const [showSidebar, setShowSidebar] = useState(false)

  // Auto-save after every successful Gemini response.
  // This effect runs whenever currentProject changes (i.e. a new extension was generated).
  // At that point React has already re-rendered with the latest messages and geminiHistory,
  // so we read fresh values from the closure.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!currentProject) return
    saveSession({
      id: sessionId,
      name: currentProject.name,
      createdAt: Date.now(),   // saveSession preserves original createdAt on updates
      updatedAt: Date.now(),
      project: currentProject,
      history: geminiHistory,
      messages
    })
  }, [currentProject])

  // Called when user clicks "New":
  // save the current session only if Gemini has already responded at least once,
  // then reset everything to a blank state.
  function handleNew() {
    if (currentProject) {
      saveSession({
        id: sessionId,
        name: currentProject.name,
        createdAt: Date.now(),
        updatedAt: Date.now(),
        project: currentProject,
        history: geminiHistory,
        messages
      })
    }
    reset()
    setShowSidebar(false)
  }

  // Called when the user clicks a session in the sidebar:
  // restore the full project, chat messages, and Gemini conversation history.
  function handleLoadSession(session: Session) {
    loadSession(session.id, session.messages, session.project, session.history)
    setShowSidebar(false)
  }

  return (
    // Slate-50 canvas — the neutral gray background the cards float on
    <div className="flex flex-col h-screen bg-gray-100 text-gray-900 overflow-hidden p-5 gap-4">

      {/* Top navigation bar */}
      <TopBar
        onHistory={() => setShowSidebar(prev => !prev)}
        onNew={handleNew}
      />

      {/* Chat card — grows to fill available space */}
      <div className="flex-1 min-h-0 bg-white rounded-xl shadow-md overflow-hidden">
        <ChatPanel
          messages={messages}
          isLoading={isLoading}
          onSend={sendMessage}
        />
      </div>

      {/* Preview card — fixed height */}
      <div className="h-[42%] min-h-0 bg-white rounded-xl shadow-md overflow-hidden">
        <PreviewPanel project={currentProject} />
      </div>

      {/* Session sidebar — rendered on top of everything when History is open */}
      {showSidebar && (
        <SessionSidebar
          sessions={sessions}
          onLoad={handleLoadSession}
          onDelete={deleteSession}
          onRename={renameSession}
          onClose={() => setShowSidebar(false)}
        />
      )}

    </div>
  )
}
