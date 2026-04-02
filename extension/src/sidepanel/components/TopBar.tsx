// TopBar.tsx
// Props:
//   onHistory — called when the user clicks History, toggles the session sidebar
//   onNew     — called when the user clicks New, saves current session and resets

interface TopBarProps {
  onHistory: () => void
  onNew: () => void
}

export default function TopBar({ onHistory, onNew }: TopBarProps) {
  return (
    // Navigation-only row — buttons centered in the left third
    <div className="flex items-center shrink-0 mt-4">
      <div className="w-1/3 flex items-center justify-center">
      {/* Action buttons — blue-tinted, spacious, premium feel */}
      <div className="flex gap-2.5 shrink-0">
        <button
          onClick={onHistory}
          className="px-[36px] py-[14px] text-[17px] font-medium text-gray-600 bg-gray-100 hover:bg-gray-200 border border-gray-200 rounded-lg shadow-sm transition-colors flex items-center [&>svg]:w-8 [&>svg]:h-8"
          title="History"
        >
          <svg xmlns="http://www.w3.org/2000/svg" className="w-6 h-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="M12 6.5C10.5 5 8.5 4 6 4H3a1 1 0 0 0-1 1v13a1 1 0 0 0 1 1h3.5c1.5 0 3 .5 4.5 1.5"/>
            <path d="M12 6.5C13.5 5 15.5 4 18 4h3a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-3.5c-1.5 0-3 .5-4.5 1.5"/>
            <line x1="12" y1="6.5" x2="12" y2="20.5"/>
          </svg>
        </button>
        <button
          onClick={onNew}
          className="px-[36px] py-[14px] text-[32px] font-medium text-gray-600 bg-gray-100 hover:bg-gray-200 border border-gray-200 rounded-lg shadow-sm transition-colors leading-none"
          title="New"
        >
          +
        </button>
      </div>
      </div>
    </div>
  )
}
