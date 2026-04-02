import { useState } from 'react'
import type { Session } from '../hooks/useSessions'

interface SessionSidebarProps {
  sessions: Session[]
  onLoad: (session: Session) => void
  onDelete: (id: string) => void
  onRename: (id: string, name: string) => void
  onClose: () => void
}

export default function SessionSidebar({ sessions, onLoad, onDelete, onRename, onClose }: SessionSidebarProps) {
  // Which session's name is currently being edited inline
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editingName, setEditingName] = useState('')

  // Which session's delete button has been clicked once (waiting for confirmation)
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null)

  function startEdit(session: Session) {
    setEditingId(session.id)
    setEditingName(session.name)
  }

  function commitEdit(id: string) {
    if (editingName.trim()) onRename(id, editingName.trim())
    setEditingId(null)
  }

  function handleDeleteClick(e: React.MouseEvent, id: string) {
    e.stopPropagation()
    if (confirmDeleteId === id) {
      onDelete(id)
      setConfirmDeleteId(null)
    } else {
      setConfirmDeleteId(id)
    }
  }

  function formatDate(ts: number): string {
    return new Date(ts).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
  }

  // Sessions sorted newest-first by updatedAt
  const sorted = [...sessions].sort((a, b) => b.updatedAt - a.updatedAt)

  return (
    // Semi-transparent full-screen backdrop — clicking it closes the sidebar
    <div className="fixed inset-0 z-40 bg-black/20" onClick={onClose}>

      {/* Sidebar panel — height fits content, not the full panel */}
      <div
        className="absolute top-0 left-0 w-72 max-h-full bg-white border-r border-b border-gray-200 shadow-xl flex flex-col rounded-br-xl overflow-hidden"
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div className="relative flex items-center justify-center px-4 py-4 border-b border-gray-100 shrink-0">
          <span className="text-gray-900 font-semibold text-sm underline">Saved Extensions</span>
          <button
            onClick={onClose}
            className="absolute right-4 text-gray-400 hover:text-gray-600 transition-colors text-lg leading-none"
          >
            ✕
          </button>
        </div>

        {/* Session list */}
        <div className="flex-1 overflow-y-auto">
          {sorted.length === 0 && (
            <p className="text-gray-400 text-xs text-center mt-10 px-4">
              No saved projects yet.
              <br />Generate an extension to save it automatically.
            </p>
          )}

          {sorted.map(session => (
            <div
              key={session.id}
              className="group flex items-center gap-2 pl-5 pr-3 py-3 hover:bg-gray-50 cursor-pointer border-b border-gray-50 transition-colors"
              onClick={() => onLoad(session)}
            >
              {/* Name + date */}
              <div className="flex-1 min-w-0">
                {editingId === session.id ? (
                  // Inline rename input — shown on double-click
                  <input
                    autoFocus
                    value={editingName}
                    onChange={e => setEditingName(e.target.value)}
                    onBlur={() => commitEdit(session.id)}
                    onKeyDown={e => {
                      if (e.key === 'Enter') commitEdit(session.id)
                      if (e.key === 'Escape') setEditingId(null)
                    }}
                    onClick={e => e.stopPropagation()}
                    className="w-full text-sm text-gray-900 bg-white border border-indigo-300 rounded px-2 py-0.5 focus:outline-none focus:ring-2 focus:ring-indigo-100"
                  />
                ) : (
                  <p
                    className="text-sm text-gray-800 font-medium truncate"
                    onDoubleClick={e => { e.stopPropagation(); startEdit(session) }}
                    title="Double-click to rename"
                  >
                    {session.name}
                  </p>
                )}
                <p className="text-xs text-gray-400 mt-0.5">{formatDate(session.updatedAt)}</p>
              </div>

              {/* Delete button — hidden until hover, turns red on first click */}
              <button
                onClick={e => handleDeleteClick(e, session.id)}
                className={`shrink-0 text-xs px-2 py-1 rounded transition-colors ${
                  confirmDeleteId === session.id
                    ? 'bg-red-100 text-red-600 hover:bg-red-200'
                    : 'text-gray-300 hover:text-red-400 opacity-0 group-hover:opacity-100'
                }`}
              >
                {confirmDeleteId === session.id ? 'Delete?' : '✕'}
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
