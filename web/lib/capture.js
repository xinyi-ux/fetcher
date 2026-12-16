/**
 * Turns whatever the user pasted into something the model can read.
 *
 * A plain web page cannot fetch instagram.com or youtube.com itself (CORS and
 * login walls), so links are sent to a public text-extraction reader. Pasted
 * caption text always stays available as the reliable fallback.
 */

import { detectPlatform } from '../../src/lib/platform.js';

const READER = 'https://r.jina.ai/';
const READER_TIMEOUT_MS = 25000;

/** Pulls the first URL out of pasted text; share sheets often wrap it in a caption. */
export function extractUrl(raw) {
  const match = String(raw || '').match(/https?:\/\/[^\s<>"']+/i);
  return match ? match[0] : '';
}

/** Rewrites the share-sheet variants into the canonical page URLs the scraper knows. */
export function canonicalUrl(url) {
  const trimmed = String(url || '').trim().replace(/[)\].,'"»]+$/, '');

  const short = trimmed.match(/^https?:\/\/youtu\.be\/([\w-]{6,})/i);
  if (short) return `https://www.youtube.com/watch?v=${short[1]}`;

  return trimmed
    .replace(/^https?:\/\/(www\.|m\.)?instagram\.com\//i, 'https://www.instagram.com/')
    .replace(/^https?:\/\/(m\.|music\.)?youtube\.com\//i, 'https://www.youtube.com/');
}

/**
 * @returns {{kind: 'empty'|'link'|'link-unsupported'|'text', url: string, platform: object|null, text: string}}
 */
export function parseInput(raw) {
  const text = String(raw || '').trim();
  if (!text) return { kind: 'empty', url: '', platform: null, text: '' };

  const url = extractUrl(text);
  if (!url) return { kind: 'text', url: '', platform: null, text };

  const canonical = canonicalUrl(url);
  const platform = detectPlatform(canonical);
  const remainder = text.split(url).join(' ').replace(/\s+/g, ' ').trim();

  return {
    kind: platform ? 'link' : 'link-unsupported',
    url: canonical,
    platform,
    text: remainder,
  };
}

/** Splits the reader's "Title / URL Source / Markdown Content" envelope. */
export function parseReaderText(raw) {
  const text = String(raw || '').replace(/\r\n/g, '\n').trim();
  const title = (text.match(/^Title:\s*(.+)$/m)?.[1] || '').trim();
  const marker = 'Markdown Content:';
  const at = text.indexOf(marker);
  const body = (at === -1 ? text : text.slice(at + marker.length)).trim();
  return { title, body };
}

/** Fetches a link through the reader. Throws with a short reason when it fails. */
export async function fetchLinkText(url, fetchImpl = fetch) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), READER_TIMEOUT_MS);

  let res;
  try {
    res = await fetchImpl(READER + url, { signal: controller.signal });
  } catch (e) {
    throw new Error(e.name === 'AbortError' ? 'the reader timed out' : 'the reader could not be reached');
  } finally {
    clearTimeout(timer);
  }

  if (!res.ok) throw new Error(`the reader replied ${res.status}`);

  const page = parseReaderText(await res.text());
  if (!page.title && !page.body) throw new Error('the reader returned no text');
  return page;
}

/** Shapes text into the payload the shared extractor expects. */
export function buildPayload({ platform = null, url = '', userText = '', title = '', body = '' }) {
  const caption = String(userText || '').trim();
  const heading = String(title || '').trim();
  const description = [caption, heading && !caption.includes(heading) ? heading : '']
    .filter(Boolean)
    .join('\n\n')
    .slice(0, 4000);

  return {
    platform: platform?.id || 'web',
    pageTitle: heading.slice(0, 300),
    description,
    transcript: '',
    visibleText: String(body || '').slice(0, 12000),
    altText: '',
    url,
  };
}

export function hasReadableText(payload) {
  return Boolean(payload && (payload.description || payload.visibleText));
}
