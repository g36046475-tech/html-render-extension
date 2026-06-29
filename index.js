// HTML Render (Universal) — SillyTavern Extension v2.0
// Makes regex-injected HTML actually render in the chat,
// including <style> and <script> tags.

(function () {
  'use strict';

  // Tags that contain HTML widgets in your regex set
  var WIDGET_TAGS = [
    'VOICE', 'HUD', 'MENU_USSR', 'RADIO_USSR',
    'DREAM', 'MEMORY', 'GARRISON', 'LETTER',
    'PARCEL', 'DOSSIER', 'PHONECALL'
  ];

  // Build a combined regex that matches any of the tags
  var tagPattern = new RegExp(
    '\\[(' + WIDGET_TAGS.join('|') + ')\\]([\\s\\S]*?)\\[/(?:' + WIDGET_TAGS.join('|') + ')\\]',
    'gi'
  );

  // Safely inject HTML+CSS+JS into a container element
  function safeInject(container, html) {
    // Create a temporary wrapper
    var tmp = document.createElement('div');
    tmp.innerHTML = html;

    // Clear the container
    container.innerHTML = '';

    // Move all nodes from tmp into container
    // Handle <style> and <script> specially so browsers execute them
    Array.from(tmp.childNodes).forEach(function (node) {
      if (node.nodeType === 1) {
        var tag = node.tagName.toLowerCase();

        if (tag === 'style') {
          var style = document.createElement('style');
          style.textContent = node.textContent;
          document.head.appendChild(style);

        } else if (tag === 'script') {
          var script = document.createElement('script');
          script.textContent = node.textContent;
          document.body.appendChild(script);

        } else {
          container.appendChild(document.importNode(node, true));
        }
      } else {
        container.appendChild(document.importNode(node, true));
      }
    });
  }

  // Process one .mes element
  function processMessage(mesEl) {
    // Skip already processed
    if (mesEl.dataset.htmlRendered) return;

    var mesText = mesEl.querySelector('.mes_text');
    if (!mesText) return;

    var original = mesText.innerHTML;

    // Check if any widget tag is present (raw or already partially rendered)
    var hasWidget = WIDGET_TAGS.some(function (tag) {
      return original.includes('[' + tag + ']') || original.includes('[/' + tag + ']');
    });

    // Also handle the case where regex already replaced tags with HTML
    // (SillyTavern shows it as escaped text — check for common widget IDs/classes)
    var hasRenderedWidget = (
      original.includes('id="iv"') ||
      original.includes('id="hud"') ||
      original.includes('id="fr"') ||
      original.includes('class="ussr-mw"') ||
      original.includes('class="rad-widget"') ||
      original.includes('class="drm-widget"') ||
      original.includes('id="raw-data"') ||
      original.includes('id="gar-raw"') ||
      original.includes('id="let-raw"') ||
      original.includes('id="par-raw"') ||
      original.includes('id="dos-raw"') ||
      original.includes('id="call-raw"')
    );

    if (!hasWidget && !hasRenderedWidget) return;

    // Mark as processed
    mesEl.dataset.htmlRendered = '1';

    if (hasRenderedWidget) {
      // The regex already ran and replaced tags with HTML,
      // but ST is showing it as escaped/plain text.
      // We need to decode and inject it properly.
      var decoded = mesText.innerHTML
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&amp;/g, '&')
        .replace(/&quot;/g, '"')
        .replace(/&#39;/g, "'");

      // Only decode if it actually changed (was escaped)
      if (decoded !== mesText.innerHTML) {
        safeInject(mesText, decoded);
      } else {
        // Already proper HTML but scripts didn't run — re-execute scripts
        mesText.querySelectorAll('script').forEach(function (oldScript) {
          var newScript = document.createElement('script');
          newScript.textContent = oldScript.textContent;
          oldScript.parentNode.replaceChild(newScript, oldScript);
        });
      }
      return;
    }

    if (hasWidget) {
      // Tags are still raw — replace them with rendered HTML from the regex replaceStrings
      // This is a fallback: just hide the raw tags cleanly
      mesText.innerHTML = original.replace(tagPattern, function (_, tag, content) {
        return '<div class="iv-fallback" style="opacity:0.4;font-style:italic;font-size:12px;padding:6px 12px;border-left:2px solid rgba(255,255,255,0.2)">[' + tag + ' widget]</div>';
      });
    }
  }

  // Process all messages
  function processAll() {
    document.querySelectorAll('.mes').forEach(processMessage);
  }

  // MutationObserver for new/updated messages
  function startObserver() {
    var chat = document.getElementById('chat');
    if (!chat) {
      setTimeout(startObserver, 600);
      return;
    }

    var observer = new MutationObserver(function (mutations) {
      var needsProcess = false;
      mutations.forEach(function (m) {
        if (m.addedNodes.length > 0) needsProcess = true;
        if (m.type === 'childList' || m.type === 'characterData') needsProcess = true;
      });
      if (needsProcess) {
        // Small delay to let ST finish its own rendering
        setTimeout(processAll, 80);
      }
    });

    observer.observe(chat, {
      childList: true,
      subtree: true,
      characterData: true
    });

    console.log('[HTMLRender] Observer active');
  }

  // Hook SillyTavern events
  function hookEvents() {
    if (window.eventSource && window.event_types) {
      var et = window.event_types;
      var evs = [
        et.CHARACTER_MESSAGE_RENDERED,
        et.USER_MESSAGE_RENDERED,
        et.MESSAGE_UPDATED,
        et.CHAT_CHANGED,
        et.CHAT_LOADED,
      ].filter(Boolean);

      evs.forEach(function (ev) {
        eventSource.on(ev, function () {
          setTimeout(processAll, 100);
        });
      });

      console.log('[HTMLRender] Hooked', evs.length, 'ST events');
    }
  }

  function init() {
    hookEvents();
    startObserver();
    setTimeout(processAll, 400);
    setTimeout(processAll, 1500);
    setTimeout(processAll, 3000);
    console.log('[HTMLRender] Initialized');
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

})();
