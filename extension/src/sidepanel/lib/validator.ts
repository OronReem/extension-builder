// validator.ts
// Validates the JSON response from Gemini before we use it.
// Returns { valid: true } if everything is fine,
// or { valid: false, error: "reason" } if something is wrong.

export interface GeneratedProject {
  name: string
  description: string
  files: {
    'manifest.json': string
    'popup.html'?: string | null
    'popup.css'?: string | null
    'popup.js'?: string | null
    'background.js'?: string | null
    'content.js'?: string | null
  }
}

interface ValidationResult {
  valid: boolean
  error?: string
}

// Patterns we never want in generated code for security reasons
const DANGEROUS_PATTERNS = ['eval(', 'document.write(', 'innerHTML =']

export function validateProject(data: unknown): ValidationResult {
  // Check it's an object at all
  if (!data || typeof data !== 'object') {
    return { valid: false, error: 'Response is not a valid object' }
  }

  const project = data as Record<string, unknown>

  // Check required top-level fields
  if (!project.name || typeof project.name !== 'string') {
    return { valid: false, error: 'Missing extension name' }
  }

  if (!project.files || typeof project.files !== 'object') {
    return { valid: false, error: 'Missing files object' }
  }

  const files = project.files as Record<string, unknown>

  // manifest.json must always be present
  if (!files['manifest.json'] || typeof files['manifest.json'] !== 'string') {
    return { valid: false, error: 'Missing manifest.json' }
  }

  // manifest.json must be valid JSON
  try {
    const manifest = JSON.parse(files['manifest.json'])
    if (manifest.manifest_version !== 3) {
      return { valid: false, error: 'manifest.json must use manifest_version 3' }
    }
  } catch {
    return { valid: false, error: 'manifest.json contains invalid JSON' }
  }

  // Check all file contents for dangerous patterns
  for (const [filename, content] of Object.entries(files)) {
    if (typeof content !== 'string') continue
    for (const pattern of DANGEROUS_PATTERNS) {
      if (content.includes(pattern)) {
        return { valid: false, error: `Unsafe pattern "${pattern}" found in ${filename}` }
      }
    }
  }

  return { valid: true }
}
