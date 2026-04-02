// config.ts
// Central place for all configuration constants.
// If any of these values change, we only update them here.

// The Vercel proxy URL — all AI requests go through this endpoint.
// It keeps the Gemini API key hidden from the extension code.
export const VERCEL_PROXY_URL = 'https://ext-builder-proxy.vercel.app/api/generate'
