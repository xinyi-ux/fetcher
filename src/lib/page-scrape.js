/**
 * Functions in this file are passed to chrome.scripting.executeScript as `func`,
 * which means Chrome serializes them with toString(). They MUST be fully
 * self-contained: no imports, no module-scope references, no closures.
 */

/** Runs in the page's isolated world. Returns whatever text we can read from the DOM. */
export function scrapePageInPage() {
  const meta = (ns) => {
    for (const n of ns) {
      const el =
        document.querySelector(`meta[property="${n}"]`) ||
        document.querySelector(`meta[name="${n}"]`);
      if (el && el.content) return el.content;
    }
    return '';
  };

  const clip = (s, max) => (s || '').replace(/\u00a0/g, ' ').trim().slice(0, max);

  // Solid blocks of on-screen text (caption panel, comments, description).
  let visible = '';
  try {
    const nodes = document.querySelectorAll('article, main, [role="main"]');
    const parts = [];
    for (const n of nodes) {
      if (n.innerText) parts.push(n.innerText);
    }
    visible = parts.join('\n');
  } catch (e) {
    visible = '';
  }

  // Instagram puts hashtags and @mentions here even when the caption is collapsed.
  let altText = '';
  try {
    const alts = document.querySelectorAll('img[alt]');
    for (const img of alts) {
      const a = img.getAttribute('alt') || '';
      if (a.length > 25) altText += a + '\n';
    }
  } catch (e) {
    altText = '';
  }

  return {
    url: location.href,
    canonical: (document.querySelector('link[rel="canonical"]') || {}).href || '',
    pageTitle: document.title || '',
    ogTitle: meta(['og:title', 'twitter:title']),
    ogDescription: meta(['og:description', 'twitter:description']),
    ogSiteName: meta(['og:site_name']),
    keywords: meta(['keywords']),
    h1: clip(document.querySelector('h1')?.innerText, 400),
    visibleText: clip(visible, 6000),
    altText: clip(altText, 3000),
  };
}

/** Runs in the page's MAIN world so it can reach YouTube's player globals. */
export function scrapeYouTubeInPage() {
  const out = {
    title: '',
    description: '',
    captionsUrl: '',
    durationSeconds: 0,
    storyboardSpec: '',
    storyboardLevel: -1,
  };
  try {
    const resp = window.ytInitialPlayerResponse || {};
    const details = resp.videoDetails || {};
    out.title = details.title || '';
    out.description = details.shortDescription || '';
    out.durationSeconds = Number(details.lengthSeconds || 0);

    const renderer = resp.captions && resp.captions.playerCaptionsTracklistRenderer;
    const tracks = (renderer && renderer.captionTracks) || [];
    if (tracks.length) {
      const english = tracks.find((t) => (t.languageCode || '').toLowerCase().startsWith('en'));
      const chosen = english || tracks[0];
      out.captionsUrl = chosen && chosen.baseUrl ? chosen.baseUrl : '';
    }

    const sb = resp.storyboards && resp.storyboards.playerStoryboardSpecRenderer;
    if (sb && typeof sb.spec === 'string') {
      out.storyboardSpec = sb.spec;
      const level = Number(sb.recommendedLevel);
      out.storyboardLevel = Number.isInteger(level) ? level : -1;
    }
  } catch (e) {
    out.error = String(e && e.message ? e.message : e);
  }
  return out;
}
