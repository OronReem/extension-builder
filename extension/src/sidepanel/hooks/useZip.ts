// useZip.ts
// Bundles the generated extension project into a downloadable ZIP file.
// Steps:
//   1. Generate icons from icon128.png at 4 sizes
//   2. Patch manifest.json to reference our icon filenames
//   3. Add all project files + icons into a JSZip archive
//   4. Trigger a browser download of the ZIP

import { useState } from 'react'
import JSZip from 'jszip'
import { generateIcons } from '../lib/iconGenerator'
import type { GeneratedProject } from '../lib/validator'

export function useZip() {
  const [isZipping, setIsZipping] = useState(false)

  async function downloadZip(project: GeneratedProject) {
    setIsZipping(true)
    try {
      // ── Step 1: generate icons ─────────────────────────────────────────────
      const icons = await generateIcons()

      // ── Step 2: patch manifest.json ────────────────────────────────────────
      // Parse the manifest string Gemini gave us, overwrite the icons fields
      // so they point to the icon files we're about to add to the ZIP,
      // then convert it back to a formatted JSON string.
      const manifest = JSON.parse(project.files['manifest.json'])

      manifest.icons = {
        '16':  'icons/16.png',
        '32':  'icons/32.png',
        '48':  'icons/48.png',
        '128': 'icons/128.png',
      }

      // If the manifest has an action (toolbar button), update its icon too
      if (manifest.action) {
        manifest.action.default_icon = {
          '16':  'icons/16.png',
          '32':  'icons/32.png',
          '48':  'icons/48.png',
          '128': 'icons/128.png',
        }
      }

      // ── Step 3: build the ZIP ──────────────────────────────────────────────
      const zip = new JSZip()

      // Add the patched manifest
      zip.file('manifest.json', JSON.stringify(manifest, null, 2))

      // Add all other non-null files (popup.html, popup.css, popup.js, etc.)
      for (const [filename, content] of Object.entries(project.files)) {
        if (filename === 'manifest.json') continue  // already added above
        if (content) zip.file(filename, content)
      }

      // Add icon PNGs — toDataURL returns "data:image/png;base64,<data>"
      // JSZip needs just the base64 part after the comma
      for (const [size, dataUrl] of Object.entries(icons)) {
        const base64 = dataUrl.split(',')[1]
        zip.file(`icons/${size}.png`, base64, { base64: true })
      }

      // ── Step 4: trigger download ───────────────────────────────────────────
      // generateAsync builds the ZIP in memory as a Blob (binary data)
      const blob = await zip.generateAsync({ type: 'blob' })

      // Create a temporary URL pointing to that blob, click it, then clean up
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      // Sanitise the extension name for use as a filename
      a.download = `${project.name.replace(/[^a-z0-9]/gi, '-').toLowerCase()}.zip`
      a.click()
      URL.revokeObjectURL(url)

    } finally {
      setIsZipping(false)
    }
  }

  return { downloadZip, isZipping }
}
