// iconGenerator.ts
// Loads icon128.png (bundled in public/icons/) and resizes it to the 4 sizes
// Chrome requires for extension icons: 16x16, 32x32, 48x48, 128x128.
// Returns a map of size → base64 PNG data URL string.

const SIZES = [16, 32, 48, 128] as const
type IconSize = typeof SIZES[number]
export type IconMap = Record<IconSize, string>

// We reference the icon via Chrome's extension URL so it works at runtime
// regardless of where the extension is installed.
const ICON_URL = chrome.runtime.getURL('icons/icon128.png')

export function generateIcons(): Promise<IconMap> {
  return new Promise((resolve, reject) => {
    const img = new Image()

    img.onload = () => {
      const result = {} as IconMap

      for (const size of SIZES) {
        // Create a canvas exactly the size we need
        const canvas = document.createElement('canvas')
        canvas.width = size
        canvas.height = size

        // Draw the source image scaled down to fill the canvas
        const ctx = canvas.getContext('2d')!
        ctx.drawImage(img, 0, 0, size, size)

        // Export as base64 PNG data URL (e.g. "data:image/png;base64,iVBOR...")
        result[size] = canvas.toDataURL('image/png')
      }

      resolve(result)
    }

    img.onerror = () => reject(new Error('Failed to load icon128.png'))

    img.src = ICON_URL
  })
}
