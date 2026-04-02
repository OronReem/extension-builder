# Extension Builder

**Build Chrome Extensions with AI — no coding required.**

🌐 **Landing page:** https://extbuilder.vercel.app
📦 **Download:** https://extbuilder.vercel.app/extension.zip

---

## What is it?

Extension Builder is an AI-powered Chrome Extension that acts as a browser-integrated IDE.
Open the side panel, describe what you want in plain English, and the tool generates a fully working Chrome Extension — with live preview, code inspection, and one-click download.

Powered by Google Gemini via a secure Vercel proxy. The API key is never exposed to the user.

---

## Project Structure

```
extension-builder/
├── extension/        ← Chrome Extension (React + TypeScript + Vite + Tailwind)
├── vercel-proxy/     ← Serverless Gemini API proxy (deployed on Vercel)
├── landing/          ← Landing page (deployed on Vercel)
└── examples.txt      ← Example prompts to try
```

---

## How to Run Locally

### 1. Clone the repo

```bash
git clone https://github.com/OronReem/extension-builder.git
cd extension-builder
```

### 2. Install extension dependencies

```bash
cd extension
npm install
```

### 3. Build the extension

```bash
npm run build
```

This outputs the compiled extension to `extension/dist/`.

### 4. Load in Chrome

1. Open Chrome and go to `chrome://extensions`
2. Enable **Developer Mode** (toggle in the top right)
3. Click **Load Unpacked**
4. Select the `extension/dist/` folder

The Extension Builder icon will appear in your toolbar. Click it to open the side panel.

---

## Vercel Proxy

The proxy lives in `vercel-proxy/` and is already deployed at:
```
https://ext-builder-proxy.vercel.app/api/generate
```

To deploy your own:

```bash
cd vercel-proxy
vercel --prod
```

Set your `GEMINI_API_KEY` as an environment variable in the Vercel dashboard.

---

## Tech Stack

| Layer | Technology |
|---|---|
| UI | React 18 + TypeScript |
| Styling | Tailwind CSS v4 |
| Build | Vite |
| AI | Gemini (`gemini-flash-latest`) via `@google/generative-ai` |
| Proxy | Vercel Serverless Functions |
| Storage | chrome.storage.local |
| Export | JSZip |
| Code View | react-syntax-highlighter |

---

## Architecture — Live Preview Bridge

The live preview runs generated extension code inside a 4-tier sandboxed bridge:

```
[Popup iframe] → postMessage → [sandbox.html] → postMessage → [PreviewPanel] → chrome.runtime → [Service Worker]
   Tier 1                        Tier 2                          Tier 3                              Tier 4
```

This is needed because Chrome MV3's Content Security Policy blocks inline scripts in extension pages.
The manifest-declared `sandbox.html` page gets relaxed CSP by default, allowing dynamic JS to run safely.

---

## Built by

Oron Reem — [GitHub](https://github.com/OronReem)
