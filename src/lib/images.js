/**
 * Browser-only image helpers shared by the web app and the extension popup.
 * Images are downscaled before being sent to the vision model so uploads stay
 * fast on mobile and well under request-size limits.
 */

export const MAX_IMAGE_COUNT = 6;
export const IMAGE_MAX_DIMENSION = 1280;
const JPEG_QUALITY = 0.82;

export function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(reader.error || new Error('Could not read the image.'));
    reader.readAsDataURL(file);
  });
}

function loadImageElement(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not decode the image.'));
    img.src = src;
  });
}

/**
 * Returns a JPEG data URL scaled so its longest side is <= maxDim.
 * If decoding/re-encoding fails (e.g. an unusual HEIC variant), the original
 * data URL is returned so the caller can still attempt the request.
 */
export async function fileToScaledDataUrl(file, { maxDim = IMAGE_MAX_DIMENSION, quality = JPEG_QUALITY } = {}) {
  const original = await readFileAsDataUrl(file);
  try {
    let source;
    if (typeof createImageBitmap === 'function') {
      try {
        source = await createImageBitmap(file);
      } catch (e) {
        source = await loadImageElement(original);
      }
    } else {
      source = await loadImageElement(original);
    }

    const width = source.width || source.naturalWidth || 0;
    const height = source.height || source.naturalHeight || 0;
    if (!width || !height) return original;

    const scale = Math.min(1, maxDim / Math.max(width, height));
    const targetW = Math.max(1, Math.round(width * scale));
    const targetH = Math.max(1, Math.round(height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) return original;
    // White backdrop so transparent PNGs do not turn black in JPEG.
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, targetW, targetH);
    ctx.drawImage(source, 0, 0, targetW, targetH);
    if (typeof source.close === 'function') {
      try { source.close(); } catch (e) { /* noop */ }
    }
    return canvas.toDataURL('image/jpeg', quality);
  } catch (e) {
    return original;
  }
}

/** Filters a FileList down to raster images. */
export function imageFiles(fileList) {
  return Array.from(fileList || []).filter(
    (file) => file && (file.type?.startsWith('image/') || /\.(jpe?g|png|webp|gif|heic|heif)$/i.test(file.name || ''))
  );
}
