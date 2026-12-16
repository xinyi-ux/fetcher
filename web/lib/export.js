/**
 * Builds a KML file for the whole library. Google My Maps imports it in one
 * step, and the resulting map then shows up in the Google Maps app under
 * Saved → Maps.
 */

import { buildQuery } from '../../src/lib/places.js';

function xmlEscape(value) {
  return String(value === null || value === undefined ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function cdata(value) {
  const text = String(value === null || value === undefined ? '' : value);
  return `<![CDATA[${text.replace(/]]>/g, ']]]]><![CDATA[>')}]]>`;
}

function coordinates(place) {
  // Without a Places key the coordinates are null; Number(null) would be 0,
  // which maps every pin to the Gulf of Guinea.
  const usable = (v) => v !== null && v !== undefined && v !== '';
  if (!usable(place.lat) || !usable(place.lng)) return '';

  const lat = Number(place.lat);
  const lng = Number(place.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return '';
  return `${lng},${lat},0`;
}

function placemark(place) {
  const address = place.address || buildQuery(place);
  const point = coordinates(place);
  const details = [
    place.note,
    place.cuisine,
    typeof place.rating === 'number' ? `${place.rating.toFixed(1)} stars` : '',
    place.mapsUrl,
  ]
    .filter(Boolean)
    .join('\n');

  return [
    '  <Placemark>',
    `    <name>${xmlEscape(place.name)}</name>`,
    `    <description>${cdata(details)}</description>`,
    address ? `    <address>${xmlEscape(address)}</address>` : '',
    point ? `    <Point><coordinates>${point}</coordinates></Point>` : '',
    '  </Placemark>',
  ]
    .filter(Boolean)
    .join('\n');
}

export function toKml(items, options = {}) {
  const title = options.title || 'Fetcher list';
  const description = options.description || '';
  const marks = (items || []).map(placemark);

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<kml xmlns="http://www.opengis.net/kml/2.2">',
    '  <Document>',
    `    <name>${xmlEscape(title)}</name>`,
    description ? `    <description>${cdata(description)}</description>` : '',
    ...marks,
    '  </Document>',
    '</kml>',
    '',
  ]
    .filter((line) => line !== '')
    .join('\n');
}
