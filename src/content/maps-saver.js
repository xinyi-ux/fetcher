/**
 * Runs on google.com/maps/*.
 *
 * Google Maps has no public API for adding a place to one of your saved lists,
 * so the only option is to drive the place page's own Save control. Every
 * selector here is a guess at Maps' internal markup, which changes often, so
 * each step falls back through several candidates and reports honestly when it
 * cannot find what it needs instead of silently doing nothing.
 */
(() => {
  if (window.__fetcherMapsSaverLoaded) return;
  window.__fetcherMapsSaverLoaded = true;

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  async function waitFor(fn, timeoutMs = 12000, intervalMs = 250) {
    const started = Date.now();
    while (Date.now() - started < timeoutMs) {
      const value = fn();
      if (value) return value;
      await sleep(intervalMs);
    }
    return null;
  }

  function isVisible(el) {
    if (!el || !el.getBoundingClientRect) return false;
    const rect = el.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return false;
    const style = getComputedStyle(el);
    return style.visibility !== 'hidden' && style.display !== 'none';
  }

  const SAVE_SELECTORS = [
    'button[data-value="Save"]',
    'button[data-value="Saved"]',
    'button[aria-label="Save"]',
    'button[aria-label="Saved"]',
    'button[aria-label^="Save"]',
    'button[aria-label^="Saved"]',
    '[role="button"][aria-label="Save"]',
    '[role="button"][aria-label="Saved"]',
    'button[jsaction*="pane.rating.save"]',
  ];

  function findSaveButton() {
    for (const selector of SAVE_SELECTORS) {
      for (const el of document.querySelectorAll(selector)) {
        if (isVisible(el)) return el;
      }
    }
    return null;
  }

  function saveButtonState(btn) {
    if (!btn) return 'unknown';
    const value = btn.getAttribute('data-value') || '';
    const label = btn.getAttribute('aria-label') || btn.textContent || '';
    if (/saved/i.test(value) || /^saved/i.test(label.trim())) return 'saved';
    if (/save/i.test(value) || /^save/i.test(label.trim())) return 'unsaved';
    return 'unknown';
  }

  function normalize(text) {
    return String(text || '')
      .replace(/\s+/g, ' ')
      .trim()
      .toLowerCase();
  }

  const ROW_SELECTORS = [
    '[role="menuitemcheckbox"]',
    '[role="menuitem"]',
    '[role="checkbox"]',
    '[role="listitem"]',
    'li',
    'button',
  ];

  function findListRow(listName) {
    const needle = normalize(listName);
    if (!needle) return null;

    const seen = new Set();
    for (const selector of ROW_SELECTORS) {
      for (const el of document.querySelectorAll(selector)) {
        if (seen.has(el) || !isVisible(el)) continue;
        seen.add(el);

        const text = normalize(el.innerText || el.textContent);
        if (!text || !text.includes(needle)) continue;
        // Guard against matching a giant container whose text happens to include the name.
        if (text.length > needle.length * 6 + 40) continue;

        const clickable =
          el.closest('[role="menuitemcheckbox"], [role="menuitem"], [role="checkbox"], button') || el;
        return { clickable, alreadyChecked: isChecked(el) };
      }
    }
    return null;
  }

  function isChecked(el) {
    const nodes = [el, ...el.querySelectorAll('[aria-checked], input[type="checkbox"]')];
    for (const n of nodes) {
      if (n.getAttribute && n.getAttribute('aria-checked') === 'true') return true;
      if (n.checked === true) return true;
    }
    return false;
  }

  function pressEscape() {
    const target = document.querySelector('[role="dialog"]') || document.body;
    for (const type of ['keydown', 'keyup']) {
      target.dispatchEvent(
        new KeyboardEvent(type, { key: 'Escape', code: 'Escape', keyCode: 27, which: 27, bubbles: true })
      );
    }
  }

  async function saveToList(listName) {
    const button = await waitFor(findSaveButton, 15000);
    if (!button) {
      const looksLikeSearch = /\/maps\/search\//.test(location.href);
      return {
        ok: false,
        reason: looksLikeSearch
          ? 'Google showed search results instead of a place page. Pick the right pin and save it.'
          : 'Could not find a Save button on this page.',
      };
    }

    const wasSaved = saveButtonState(button) === 'saved';
    button.click();

    if (!listName) {
      await sleep(1200);
      const nowSaved = saveButtonState(findSaveButton()) === 'saved';
      if (nowSaved) {
        pressEscape();
        return { ok: true, reason: 'Saved to your default list.' };
      }
      return {
        ok: false,
        reason: 'Clicked Save but no list was chosen. Set a list name in settings to target one.',
      };
    }

    const row = await waitFor(() => findListRow(listName), 10000, 300);
    if (!row) {
      pressEscape();
      return {
        ok: false,
        reason: wasSaved
          ? `Place is already saved, but the list "${listName}" was not offered in the save panel.`
          : `Could not find a saved list named "${listName}" in the save panel.`,
      };
    }

    if (row.alreadyChecked) {
      pressEscape();
      return { ok: true, reason: `Already saved to "${listName}".` };
    }

    row.clickable.click();
    await sleep(900);

    const settled = saveButtonState(findSaveButton());
    pressEscape();

    if (settled === 'saved') return { ok: true, reason: `Saved to "${listName}".` };
    if (settled === 'unsaved') {
      return { ok: false, reason: `Clicked "${listName}" but the place still looks unsaved.` };
    }
    return { ok: true, reason: `Clicked "${listName}"; check the list to confirm.` };
  }

  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (message?.type !== 'FETCHER_SAVE_PLACE') return false;

    saveToList(message.listName || '')
      .then((result) => sendResponse(result))
      .catch((err) => sendResponse({ ok: false, reason: err?.message || String(err) }));

    return true;
  });
})();
