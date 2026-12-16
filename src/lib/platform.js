export function detectPlatform(url = '') {
  if (/^https?:\/\/(www\.|m\.)?youtube\.com\/(shorts|watch|live)/.test(url)) {
    return { id: 'youtube', label: 'YouTube video' };
  }
  if (/^https?:\/\/www\.instagram\.com\/(reels?|p)\//.test(url)) {
    return { id: 'instagram', label: 'Instagram post' };
  }
  return null;
}
