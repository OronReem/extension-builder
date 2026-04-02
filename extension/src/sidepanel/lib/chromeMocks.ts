// chromeMocks.ts
//
// Exports a string of plain JavaScript — NOT code that runs here.
// PreviewPanel injects this string into the generated popup.html as a <script>
// before handing it to the sandboxed iframe.
//
// Inside the sandbox the generated extension's popup.js calls chrome.* APIs
// as if it were a real extension. This script intercepts those calls and either:
//   a) handles them locally (storage — in-memory object, no real I/O needed)
//   b) forwards them to PreviewPanel via postMessage (tabs, notifications)
//
// PreviewPanel then responds with a CHROME_API_RESPONSE message carrying the
// result, which resolves the Promise the generated code was awaiting.

export const CHROME_MOCKS_SCRIPT = `
(function () {

  // ── Pending call registry ────────────────────────────────────────────────
  // Each elevated call (tabs, notifications) gets a numeric ID.
  // When PreviewPanel replies we look up the resolver and settle the Promise.
  const _pending = {};
  let _nextId = 1;

  function _callParent(api, args) {
    return new Promise(function (resolve) {
      const id = _nextId++;
      _pending[id] = resolve;
      window.parent.postMessage(
        { type: 'CHROME_API_CALL', id: id, api: api, args: args },
        '*'
      );
    });
  }

  // Listen for responses from PreviewPanel
  window.addEventListener('message', function (event) {
    const msg = event.data;
    if (msg && msg.type === 'CHROME_API_RESPONSE' && _pending[msg.id]) {
      const resolve = _pending[msg.id];
      delete _pending[msg.id];
      resolve(msg.result);
    }
  });

  // ── In-memory storage ────────────────────────────────────────────────────
  // Sandboxed iframes (no allow-same-origin) have a null origin and cannot
  // access real localStorage. A plain object works just as well for preview.
  const _store = {};

  // ── chrome object ────────────────────────────────────────────────────────
  window.chrome = {

    storage: {
      local: {
        get: function (keys, callback) {
          let result = {};

          if (keys === null || keys === undefined) {
            // Return everything
            Object.assign(result, _store);

          } else if (typeof keys === 'string') {
            result[keys] = _store[keys];

          } else if (Array.isArray(keys)) {
            keys.forEach(function (k) { result[k] = _store[k]; });

          } else if (typeof keys === 'object') {
            // keys is { key: defaultValue, ... }
            Object.keys(keys).forEach(function (k) {
              result[k] = (k in _store) ? _store[k] : keys[k];
            });
          }

          if (callback) callback(result);
          return Promise.resolve(result);
        },

        set: function (items, callback) {
          Object.assign(_store, items);
          if (callback) callback();
          return Promise.resolve();
        },

        remove: function (keys, callback) {
          if (typeof keys === 'string') {
            delete _store[keys];
          } else if (Array.isArray(keys)) {
            keys.forEach(function (k) { delete _store[k]; });
          }
          if (callback) callback();
          return Promise.resolve();
        },

        clear: function (callback) {
          Object.keys(_store).forEach(function (k) { delete _store[k]; });
          if (callback) callback();
          return Promise.resolve();
        }
      }
    },

    tabs: {
      create: function (props, callback) {
        const p = _callParent('tabs.create', [props]);
        if (callback) p.then(callback);
        return p;
      },
      query: function (queryInfo, callback) {
        const p = _callParent('tabs.query', [queryInfo]);
        if (callback) p.then(callback);
        return p;
      },
      // sendMessage — popup.js uses this to talk to content.js.
      // PreviewPanel intercepts it, grabs the generated content.js code,
      // and forwards everything to the service worker which injects it
      // into the real page via chrome.scripting.executeScript.
      sendMessage: function (tabId, message, callback) {
        const p = _callParent('tabs.sendMessage', [tabId, message]);
        if (callback) p.then(callback);
        return p;
      }
    },

    runtime: {
      sendMessage: function (message, callback) {
        const p = _callParent('runtime.sendMessage', [message]);
        if (callback) p.then(callback);
        return p;
      },
      onMessage: {
        // No-op: generated extensions sometimes register a listener even in
        // their popup — that's fine, nothing will ever fire it in the sandbox.
        addListener: function () {}
      },
      lastError: null
    },

    scripting: {
      // executeScript — popup.js passes a function to run on the active tab.
      // We serialise it with .toString() so it can travel through postMessage,
      // then the service worker re-creates and executes it on the real page.
      executeScript: function (options, callback) {
        var funcStr = options.func ? options.func.toString() : '';
        // Wrap the raw result in Chrome's standard format: [{result: value}]
        // so popup code doing results[0].result works just like the real API.
        var p = _callParent('scripting.executeScript', [funcStr]).then(function(result) {
          return [{ result: result }];
        });
        if (callback) p.then(callback);
        return p;
      },
      insertCSS: function (options, callback) {
        var p = _callParent('scripting.executeScript', ['/* insertCSS: ' + JSON.stringify(options.css) + ' */']);
        if (callback) p.then(callback);
        return p;
      }
    },

    notifications: {
      create: function (idOrOptions, optionsOrCallback, callback) {
        // chrome.notifications.create has two valid signatures:
        //   create(id, options, callback)
        //   create(options, callback)
        let notifId, notifOptions, notifCallback;
        if (typeof idOrOptions === 'string') {
          notifId       = idOrOptions;
          notifOptions  = optionsOrCallback;
          notifCallback = callback;
        } else {
          notifId       = '';
          notifOptions  = idOrOptions;
          notifCallback = optionsOrCallback;
        }
        const p = _callParent('notifications.create', [notifId, notifOptions]);
        if (notifCallback) p.then(notifCallback);
        return p;
      }
    }

  };

  // ── Download intercept ────────────────────────────────────────────────────
  // Sandboxed iframes cannot trigger real file downloads — the browser blocks them.
  // We override document.createElement so that when popup.js creates an <a download>
  // and calls .click(), we intercept it, read the blob content with FileReader,
  // and postMessage it up to PreviewPanel as a DOWNLOAD_FILE message.
  // PreviewPanel (which is NOT sandboxed) then triggers the real browser download.
  var _origCreateElement = document.createElement.bind(document);
  document.createElement = function(tag) {
    var el = _origCreateElement(tag);
    if (tag.toLowerCase() === 'a') {
      var _origClick = el.click.bind(el);
      el.click = function() {
        if (el.download) {
          var href = el.href;
          if (href && href.startsWith('blob:')) {
            // Blob URLs can be fetched inside the sandbox — read it, convert to data URL
            fetch(href).then(function(r) { return r.blob(); }).then(function(blob) {
              var reader = new FileReader();
              reader.onloadend = function() {
                window.parent.postMessage(
                  { type: 'DOWNLOAD_FILE', filename: el.download || 'download', dataUrl: reader.result },
                  '*'
                );
              };
              reader.readAsDataURL(blob);
            });
          } else if (href && href.startsWith('data:')) {
            // Already a data URL — send directly
            window.parent.postMessage(
              { type: 'DOWNLOAD_FILE', filename: el.download || 'download', dataUrl: href },
              '*'
            );
          } else {
            _origClick();
          }
          return;
        }
        _origClick();
      };
    }
    return el;
  };

})();
`;
