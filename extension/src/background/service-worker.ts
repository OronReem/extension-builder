// Layer 3 of the 3-tier bridge: Background Service Worker

// Set panel behavior on install and on every service worker startup
chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(console.error);

// Also set it when the extension is first installed or updated
chrome.runtime.onInstalled.addListener(() => {
  chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(console.error);
});

// Fallback: manually open the side panel when the icon is clicked
chrome.action.onClicked.addListener((tab) => {
  if (tab.id) {
    chrome.sidePanel.open({ tabId: tab.id }).catch(console.error);
  }
});

// Message handler — will be expanded in Step 5 to handle chrome API calls
// forwarded from the preview sandbox mediator
chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message.type === 'CHROME_API_CALL') {
    handleChromeApiCall(message.api, message.args)
      .then(sendResponse)
      .catch((err) => sendResponse({ error: err.message }));
    return true;
  }
});

async function handleChromeApiCall(api: string, args: unknown[]): Promise<unknown> {
  switch (api) {
    case 'tabs.create':
      return chrome.tabs.create(args[0] as chrome.tabs.CreateProperties);

    case 'tabs.query':
      return chrome.tabs.query(args[0] as chrome.tabs.QueryInfo);

    // tabs.sendMessage — inject the generated content.js into the real active tab
    // and immediately fire its onMessage handler with the popup's message.
    // args[0] = tabId (ignored — we always target the active tab)
    // args[1] = message (the object popup.js passed to sendMessage)
    // args[2] = contentJsCode (the generated content.js string, added by PreviewPanel)
    case 'tabs.sendMessage': {
      const message        = args[1];
      const contentJsCode  = args[2] as string;

      const [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (!activeTab?.id) throw new Error('No active tab found');

      // executeScript injects a function into the real page's MAIN world.
      // world: 'MAIN' means the code runs in the page's own JS context,
      // so document.body, window, etc. all refer to the real page.
      const results = await chrome.scripting.executeScript({
        target: { tabId: activeTab.id },
        world:  'MAIN',
        // The function receives (contentJsCode, message) as arguments.
        // It wraps the content script in a function with 'chrome' as a parameter,
        // providing a mock that intercepts onMessage.addListener and fires the
        // handler immediately — making the content script run as if messaged for real.
        func: (code: string, msg: unknown) => {
          let capturedResponse: unknown = null;

          const mockChrome = {
            runtime: {
              onMessage: {
                addListener(handler: (m: unknown, s: unknown, cb: (r: unknown) => void) => void) {
                  handler(msg, {}, (r: unknown) => { capturedResponse = r; });
                }
              },
              sendMessage: () => {}
            },
            storage: {
              local: {
                get:   (_: unknown, cb?: (r: Record<string, unknown>) => void) => cb && cb({}),
                set:   (_: unknown, cb?: () => void)                           => cb && cb(),
                remove:(_: unknown, cb?: () => void)                           => cb && cb(),
              }
            }
          };

          try {
            // new Function avoids eval while still running dynamic code.
            // 'chrome' becomes a named parameter, so all chrome.* calls
            // inside the content script use our mock instead of the real API.
            // eslint-disable-next-line no-new-func
            new Function('chrome', code)(mockChrome);
          } catch (e) {
            console.error('[Preview] Content script error:', e);
          }

          return capturedResponse;
        },
        args: [contentJsCode, message],
      });

      return results[0]?.result ?? null;
    }

    case 'scripting.executeScript': {
      const funcString = args[0] as string;
      const [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (!activeTab?.id) throw new Error('No active tab found');

      const results = await chrome.scripting.executeScript({
        target: { tabId: activeTab.id },
        world:  'MAIN',
        // Reconstruct the function from its string form, call it, and return the result
        // so the popup's callback receives it (e.g. an array of links).
        // eslint-disable-next-line no-new-func
        func: (code: string) => { return new Function('return ' + code)()(); },
        args: [funcString],
      });
      return results[0]?.result ?? null;
    }

    case 'notifications.create':
      return new Promise((resolve) => {
        chrome.notifications.create(
          args[0] as string,
          args[1] as chrome.notifications.NotificationCreateOptions,
          resolve
        );
      });

    default:
      throw new Error(`Unsupported Chrome API: ${api}`);
  }
}
