import SyntaxHighlighter from 'react-syntax-highlighter'
import { vscDarkPlus } from 'react-syntax-highlighter/dist/esm/styles/prism'

// Detects the language for syntax highlighting based on the file extension
function getLanguage(filename: string): string {
  if (filename.endsWith('.json')) return 'json'
  if (filename.endsWith('.html')) return 'html'
  if (filename.endsWith('.css')) return 'css'
  if (filename.endsWith('.js') || filename.endsWith('.ts')) return 'javascript'
  return 'text'
}

interface FileModalProps {
  file: { name: string; content: string }
  onClose: () => void
}

export default function FileModal({ file, onClose }: FileModalProps) {
  return (
    // Dark overlay behind the modal — clicking it closes the modal
    <div
      className="fixed inset-0 bg-black/70 z-50 flex items-center justify-center p-4"
      onClick={onClose}
    >
      {/* Modal box — stop clicks from bubbling to the overlay */}
      <div
        className="bg-white rounded-none w-full max-w-lg max-h-[80vh] flex flex-col shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-gray-200">
          <span className="text-gray-900 text-sm font-mono font-semibold">{file.name}</span>
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-gray-700 transition-colors text-lg leading-none"
          >
            ✕
          </button>
        </div>

        {/* Syntax highlighted file content */}
        <div className="overflow-y-auto rounded-none">
          <SyntaxHighlighter
            language={getLanguage(file.name)}
            style={vscDarkPlus}
            customStyle={{ margin: 0, borderRadius: '0 0 12px 12px', fontSize: '12px' }}
          >
            {file.content}
          </SyntaxHighlighter>
        </div>
      </div>
    </div>
  )
}
