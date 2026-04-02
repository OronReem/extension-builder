const { GoogleGenerativeAI } = require('@google/generative-ai');

module.exports = async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  try {
    const { prompt, history } = req.body;

    if (!prompt) return res.status(400).json({ error: 'Missing prompt' });

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) return res.status(500).json({ error: 'API key not configured' });

    const systemInstruction = `You are an expert Chrome Extension developer specializing in Manifest V3.
When the user describes an extension idea, respond ONLY with a valid JSON object in this exact schema:
{
  "name": "Extension Name",
  "description": "Short description",
  "files": {
    "manifest.json": "<full manifest v3 JSON as string>",
    "popup.html": "<full HTML string or null>",
    "popup.css": "<full CSS string or null>",
    "popup.js": "<full JS string or null>",
    "background.js": "<full service worker JS string or null>",
    "content.js": "<full content script JS string or null>"
  }
}
Rules:
- Only include files that are needed for the extension.
- manifest.json must always be included and valid Manifest V3.
- Use "manifest_version": 3 always.
- Do not use eval(), inline event handlers, or remote scripts.
- All JS must be vanilla JavaScript, no imports or external libraries.
- Respond with ONLY the JSON object, no markdown, no explanation, no code fences.`;

    const genAI = new GoogleGenerativeAI(apiKey);
    const model = genAI.getGenerativeModel({
      model: 'gemini-flash-latest',
      systemInstruction
    });

    const chatHistory = (history || []).map(item => ({
      role: item.role,
      parts: item.parts
    }));

    const chat = model.startChat({ history: chatHistory });

    const result = await chat.sendMessage(prompt);
    const raw = result.response.text().trim();

    if (!raw) return res.status(500).json({ error: 'Empty response from Gemini' });

    const cleaned = raw.replace(/^```json\s*/i, '').replace(/^```\s*/i, '').replace(/```\s*$/i, '').trim();

    let parsed;
    try {
      parsed = JSON.parse(cleaned);
    } catch (e) {
      return res.status(500).json({ error: 'Gemini returned invalid JSON', raw: cleaned });
    }

    return res.status(200).json(parsed);

  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
};
