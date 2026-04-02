import { useEffect, useRef, useState } from 'react'
import type { GeneratedProject } from '../lib/validator'
import { CHROME_MOCKS_SCRIPT } from '../lib/chromeMocks'
import { useZip } from '../hooks/useZip'

interface PreviewPanelProps {
  project: GeneratedProject | null
}

// Builds a single self-contained HTML string from the generated project files.
// We extract the <body> content from popup.html and rebuild the document with:
//   1. Chrome mocks injected first (so popup.js finds window.chrome ready)
//   2. popup.css inlined as a <style> tag (no external file reference)
//   3. popup.js inlined as a <script> tag (no external file reference)
function buildSrcdoc(project: GeneratedProject): string {
  const html = project.files['popup.html'] ?? ''
  const css  = project.files['popup.css']  ?? ''
  const js   = project.files['popup.js']   ?? ''

  // Pull out everything inside <body>...</body>
  // If Gemini omits the body tags (rare), fall back to the full HTML string
  const bodyMatch   = html.match(/<body[^>]*>([\s\S]*?)<\/body>/i)
  const rawBody     = bodyMatch ? bodyMatch[1] : html
  // Strip any <script> tags from the body — Gemini often adds <script src="popup.js">
  // which fails in the sandbox (no real files). We inject popup.js inline below.
  const bodyContent = rawBody.replace(/<script\b[\s\S]*?<\/script>/gi, '')

  return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<script>${CHROME_MOCKS_SCRIPT}</script>
${css ? `<style>${css}</style>` : ''}
</head>
<body>
${bodyContent}
${js ? `<script>
window.onerror = function(msg, src, line, col, err) {
  var d = document.createElement('div');
  d.style.cssText = 'position:fixed;bottom:0;left:0;right:0;background:red;color:white;font-size:10px;padding:4px;z-index:9999;';
  d.textContent = 'JS Error: ' + msg;
  document.body.appendChild(d);
};
try { ${js} } catch(e) {
  var d = document.createElement('div');
  d.style.cssText = 'position:fixed;bottom:0;left:0;right:0;background:red;color:white;font-size:10px;padding:4px;z-index:9999;';
  d.textContent = 'JS Error: ' + e.message;
  document.body.appendChild(d);
}
<\/script>` : ''}
</body>
</html>`
}

export default function PreviewPanel({ project }: PreviewPanelProps) {
  const iframeRef  = useRef<HTMLIFrameElement>(null)
  const projectRef = useRef<GeneratedProject | null>(null)
  const [toast, setToast] = useState<string | null>(null)
  const { downloadZip, isZipping } = useZip()
  // sandbox.html is declared in manifest "sandbox.pages" — it gets 'unsafe-inline'
  // CSP by default, allowing popup.js to run. It acts as a transparent relay,
  // forwarding postMessages between this panel and the nested popup iframe.
  const sandboxUrl = chrome.runtime.getURL('sandbox.html')

  // Keep projectRef in sync so the message handler always sees the latest project
  // without needing to re-register the listener every time project changes
  useEffect(() => {
    projectRef.current = project
  }, [project])

  // Send the generated HTML to sandbox.html whenever the project changes
  useEffect(() => {
    if (!project?.files['popup.html']) return
    iframeRef.current?.contentWindow?.postMessage(
      { type: 'LOAD_HTML', html: buildSrcdoc(project) },
      '*'
    )
  }, [project])

  // ── postMessage bridge (Tier 1 → Tier 2) ─────────────────────────────────
  useEffect(() => {
    function handleMessage(event: MessageEvent) {
      const msg = event.data
      if (!msg) return

      // File download from sandbox — popup.js created a blob and triggered a download.
      // The sandbox can't download files directly, so the mock sends us the data URL
      // and we trigger the real download here from the non-sandboxed extension page.
      if (msg.type === 'DOWNLOAD_FILE') {
        const a = document.createElement('a')
        a.href = msg.dataUrl
        a.download = msg.filename
        document.body.appendChild(a)
        a.click()
        document.body.removeChild(a)
        return
      }

      if (msg.type !== 'CHROME_API_CALL') return

      const { id, api, args } = msg as { id: number; api: string; args: unknown[] }

      function reply(result: unknown) {
        iframeRef.current?.contentWindow?.postMessage(
          { type: 'CHROME_API_RESPONSE', id, result },
          '*'
        )
      }

      switch (api) {

        // tabs.create — show a toast so the user understands what would happen,
        // but don't actually open a tab (this is a preview, not a real extension)
        case 'tabs.create': {
          const props = args[0] as { url?: string } | undefined
          showToast(`↗ Would open tab: ${props?.url ?? '(no url)'}`)
          reply({ id: 0, url: props?.url ?? '' })
          break
        }

        // tabs.query — forward to the service worker so we get real tab data.
        // Useful for extensions like a tab counter that display live tab counts.
        case 'tabs.query': {
          chrome.runtime.sendMessage(
            { type: 'CHROME_API_CALL', api: 'tabs.query', args },
            (result) => reply(result)
          )
          break
        }

        // tabs.sendMessage — popup.js is trying to talk to content.js.
        // We grab the generated content.js, ship it to the service worker,
        // which injects it into the real active tab and fires the message handler.
        // This is what makes dark mode, word replace, link extract etc. work on real pages.
        case 'tabs.sendMessage': {
          const contentJsCode = projectRef.current?.files['content.js'] ?? ''
          if (!contentJsCode) {
            showToast('⚠️ This extension has no content script')
            reply(null)
            break
          }
          // args[0] = tabId, args[1] = message — we append contentJsCode as args[2]
          chrome.runtime.sendMessage(
            { type: 'CHROME_API_CALL', api: 'tabs.sendMessage', args: [...args, contentJsCode] },
            (result) => reply(result)
          )
          break
        }

        // scripting.executeScript — popup.js sent a serialised function string.
        // Forward to the service worker which executes it on the real active tab.
        case 'scripting.executeScript': {
          chrome.runtime.sendMessage(
            { type: 'CHROME_API_CALL', api: 'scripting.executeScript', args },
            (result) => reply(result)
          )
          break
        }

        // notifications.create — show the notification title as a toast
        case 'notifications.create': {
          const options = args[1] as { title?: string; message?: string } | undefined
          showToast(`🔔 ${options?.title ?? 'Notification'}: ${options?.message ?? ''}`)
          reply(args[0] ?? 'notif-1')
          break
        }

        // runtime.sendMessage — generated popup trying to message its own background.
        // We can't simulate that, so acknowledge and let the popup continue.
        case 'runtime.sendMessage': {
          showToast('📨 Message sent to background (preview only)')
          reply(null)
          break
        }

        default:
          reply(null)
      }
    }

    window.addEventListener('message', handleMessage)
    return () => window.removeEventListener('message', handleMessage)
  }, [])

  function showToast(message: string) {
    setToast(message)
    setTimeout(() => setToast(null), 3000)
  }

  function handleRefresh() {
    if (!project?.files['popup.html']) return
    iframeRef.current?.contentWindow?.postMessage(
      { type: 'LOAD_HTML', html: buildSrcdoc(project) },
      '*'
    )
  }

  return (
    // No background here — the white card in App.tsx provides it
    <div className="flex flex-col h-full">

      {/* Preview header — title centered, refresh icon pinned to the right */}
      <div className="relative flex items-center px-5 py-6 shrink-0 border-b border-gray-200 bg-gray-50">
        <span className="absolute left-1/2 -translate-x-1/2 text-gray-600 text-[18px] font-bold uppercase tracking-widest">Live Preview</span>
        <button
          onClick={handleRefresh}
          disabled={!project?.files['popup.html']}
          className="ml-auto p-2.5 text-gray-400 hover:text-gray-600 hover:bg-gray-200 rounded-lg transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
          title="Refresh preview"
        >
          <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/>
            <path d="M3 3v5h5"/>
          </svg>
        </button>
      </div>

      {/* Preview area — sits inside the card with slight inset margins */}
      <div className="flex-1 min-h-0 mx-3 mt-2 mb-1 rounded-lg bg-slate-50 border border-gray-200 overflow-hidden relative">
        {project?.files['popup.html'] ? (
          <>
            <iframe
              ref={iframeRef}
              src={sandboxUrl}
              onLoad={() => {
                if (project?.files['popup.html']) {
                  iframeRef.current?.contentWindow?.postMessage(
                    { type: 'LOAD_HTML', html: buildSrcdoc(project) },
                    '*'
                  )
                }
              }}
              className="w-full h-full"
              title="Extension Preview"
            />
            {toast && (
              <div className="absolute bottom-3 left-3 right-3 bg-gray-800 text-white text-xs px-3 py-2 rounded-lg text-center">
                {toast}
              </div>
            )}
          </>
        ) : project ? (
          // Project exists but has no popup.html (background-only extension)
          <div className="flex items-center justify-center h-full text-center px-4">
            <div>
              <p className="text-gray-700 text-sm font-semibold">{project.name}</p>
              <p className="text-gray-400 text-xs mt-1">This extension runs in the background — no popup UI to preview</p>
            </div>
          </div>
        ) : (
          // Nothing generated yet
          <div className="flex items-center justify-center h-full text-center">
            <p className="text-[#6B7280] text-sm">Your extension will render here</p>
          </div>
        )}
      </div>

      {/* Download button — solid indigo, high contrast, substantial padding */}
      <div className="px-3 pb-3 pt-2 shrink-0">
        <button
          disabled={!project || isZipping}
          onClick={() => project && downloadZip(project)}
          className="w-full inline-flex items-center justify-center gap-2 min-h-[44px] bg-blue-900 hover:bg-blue-800 text-white text-lg font-semibold rounded-lg transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
        >
          <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4" viewBox="0 0 20 20" fill="currentColor">
            <path fillRule="evenodd" d="M3 17a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1zm3.293-7.707a1 1 0 011.414 0L9 10.586V3a1 1 0 112 0v7.586l1.293-1.293a1 1 0 111.414 1.414l-3 3a1 1 0 01-1.414 0l-3-3a1 1 0 010-1.414z" clipRule="evenodd"/>
          </svg>
          {isZipping ? 'Preparing ZIP...' : 'Download Extension'}
        </button>
      </div>

    </div>
  )
}
