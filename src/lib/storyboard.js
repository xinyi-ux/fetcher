/**
 * Pure helpers for YouTube storyboard contact sheets.
 *
 * Source: ytInitialPlayerResponse.storyboards.playerStoryboardSpecRenderer
 * .spec, which looks like:
 *   https://i.ytimg.com/sb/<id>/storyboard3_L$L/$N.jpg?sqp=...
 *     |48#27#100#10#10#0#default#rs$<sig>
 *     |320#180#128#3#3#5000#M$M#rs$<sig>
 *
 * The URL template uses $L for the quality level and $N for the tile name;
 * each pipe segment describes one level: width#height#frameCount#cols#rows
 * #intervalMs#namePattern#sigh. Tile files are named M0.jpg, M1.jpg, ...
 * for modern levels (namePattern "M$M").
 */

export function parseStoryboardSpec(spec) {
  const raw = String(spec || '');
  if (!raw.includes('storyboard') || !raw.includes('$L')) return null;

  const parts = raw.split('|');
  const template = parts[0];
  if (!/^https?:\/\/[^/]*ytimg\.com\//.test(template)) return null;

  const levels = [];
  parts.slice(1).forEach((segment, index) => {
    const f = segment.split('#');
    if (f.length < 8) return;
    levels.push({
      index,
      width: Number(f[0]) || 0,
      height: Number(f[1]) || 0,
      frames: Number(f[2]) || 0,
      cols: Number(f[3]) || 0,
      rows: Number(f[4]) || 0,
      intervalMs: Number(f[5]) || 0,
      namePattern: f[6] || 'M$M',
      sigh: f[7] || '',
    });
  });

  return { template, levels };
}

/**
 * Builds the URL of one mosaic tile.
 * @param {object} parsed result of parseStoryboardSpec
 * @param {number} level $L value (renderer.recommendedLevel or level.index)
 * @param {number} tile mosaic index (0-based)
 * @param {object} meta the matching level descriptor
 */
export function storyboardTileUrl(parsed, level, tile, meta) {
  if (!parsed || !meta) return '';
  const pattern = meta.namePattern || 'M$M';
  const name = pattern.includes('$M')
    ? pattern.replace('$M', String(tile))
    : `${pattern}${tile}`;

  let url = parsed.template.replace('$L', String(level)).replace('$N', name);
  // The signature lives per level in the pipe segment for current specs.
  if (meta.sigh && !/[?&]sigh=/.test(url)) {
    url += `${url.includes('?') ? '&' : '?'}sigh=${meta.sigh}`;
  }
  return url;
}

/** Total tile count implied by the level's frame/grid metadata. */
export function storyboardTileCount(meta) {
  if (!meta) return 0;
  const perTile = (meta.cols || 0) * (meta.rows || 0);
  if (!meta.frames || !perTile) return 0;
  return Math.ceil(meta.frames / perTile);
}

/** Evenly spreads `want` tile indexes across 0..count-1. */
export function pickTileIndexes(count, want) {
  const total = Math.max(0, Number(count) || 0);
  if (total === 0) return [];
  const n = Math.max(1, Math.min(Number(want) || 1, total));
  if (n === 1) return [0];
  const indexes = [];
  for (let i = 0; i < n; i += 1) {
    indexes.push(Math.round((i * (total - 1)) / (n - 1)));
  }
  return [...new Set(indexes)];
}
