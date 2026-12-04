// Shared screen-space marker sizing for tiny island nations and enclaves.
// Scaling the screen-space cap proportionally with map width keeps circles
// substantial and easy to click on large desktop screens (up to ~48px diameter
// on 1080p) while still letting tightly packed clusters (Lesser Antilles,
// Bahrain/Qatar) separate cleanly on narrow phones and portrait tablets.

export const ZOOM_CONFIG = {
  minZoom: 0.9,
  maxZoom: 50,
} as const;

export const DESKTOP_MARKER = {
  baseScreenRadius: 7,         // ~14px diameter at zoom=1 on desktop
  minMaxScreenRadius: 13,      // floor on ~768px portrait tablets (~26px diameter)
  maxScreenRadius: 24,         // ceiling on 1920px+ desktops (~48px diameter)
  widthBaseFactor: 0.0085,     // smooth base radius ramp across phone -> tablet -> desktop
  widthRadiusFactor: 0.018,    // scales max radius smoothly with map inner width
  screenGrowthExponent: 0.45,
  strokeColor: "#2d3748",
  baseScreenStrokeWidth: 1.2,
  maxScreenStrokeWidth: 2.2,
  strokeGrowthExponent: 0.22,
} as const;

export const MOBILE_MARKER = {
  baseScreenRadius: 3.8,       // ~7.6px diameter at zoom=1 on phones
  minMaxScreenRadius: 11,      // ~22px diameter at high zoom on narrow phones
  maxScreenRadius: 14,
  widthRadiusFactor: 0.022,
  screenGrowthExponent: 0.4,
  strokeColor: "#2d3748",
  baseScreenStrokeWidth: 0.9,
  maxScreenStrokeWidth: 1.6,
  strokeGrowthExponent: 0.2,
} as const;

function getBaseScreenRadius(isDesktop: boolean, mapWidth?: number): number {
  if (!mapWidth || !Number.isFinite(mapWidth)) {
    return isDesktop ? DESKTOP_MARKER.baseScreenRadius : MOBILE_MARKER.baseScreenRadius;
  }
  // Smooth continuous ramp prevents an abrupt size jump around the 768px breakpoint
  // (e.g. 768x1024 portrait iPad has inner map width ~730px vs 809x915 at ~769px).
  return Math.min(
    DESKTOP_MARKER.baseScreenRadius,
    Math.max(MOBILE_MARKER.baseScreenRadius, mapWidth * DESKTOP_MARKER.widthBaseFactor)
  );
}

function getMaxScreenRadius(isDesktop: boolean, mapWidth?: number): number {
  if (!mapWidth || !Number.isFinite(mapWidth)) {
    return isDesktop ? 18 : MOBILE_MARKER.minMaxScreenRadius;
  }
  return Math.min(
    DESKTOP_MARKER.maxScreenRadius,
    Math.max(MOBILE_MARKER.minMaxScreenRadius, mapWidth * DESKTOP_MARKER.widthRadiusFactor)
  );
}

/**
 * Desired visual marker radius in CSS/screen pixels at a given zoom level and map width.
 */
export function getMarkerScreenRadius(
  zoom: number,
  isDesktop: boolean,
  sizeMultiplier: number = 1,
  mapWidth?: number
): number {
  const safeZoom = Math.max(zoom, 0.5);
  const baseRadius = getBaseScreenRadius(isDesktop, mapWidth);
  const maxRadius = getMaxScreenRadius(isDesktop, mapWidth);
  const exponent = mapWidth && Number.isFinite(mapWidth)
    ? DESKTOP_MARKER.screenGrowthExponent
    : (isDesktop ? DESKTOP_MARKER.screenGrowthExponent : MOBILE_MARKER.screenGrowthExponent);
  const screenRadius = Math.min(
    maxRadius,
    baseRadius * Math.pow(safeZoom, exponent)
  );
  return screenRadius * sizeMultiplier;
}

/**
 * SVG-space marker radius inside <ZoomableGroup transform="scale(zoom)">.
 * Dividing screen radius by zoom prevents circles from ballooning at high zoom.
 */
export function getMarkerRadius(
  zoom: number,
  isDesktop: boolean,
  sizeMultiplier: number = 1,
  mapWidth?: number
): number {
  const safeZoom = Math.max(zoom, 0.5);
  return getMarkerScreenRadius(safeZoom, isDesktop, sizeMultiplier, mapWidth) / safeZoom;
}

/**
 * SVG-space stroke width that stays crisp in screen pixels across all zoom levels.
 */
export function getMarkerStrokeWidth(
  zoom: number,
  isDesktop: boolean,
  sizeMultiplier: number = 1
): number {
  const config = isDesktop ? DESKTOP_MARKER : MOBILE_MARKER;
  const safeZoom = Math.max(zoom, 0.5);
  const screenStroke = Math.min(
    config.maxScreenStrokeWidth,
    config.baseScreenStrokeWidth * Math.pow(safeZoom, config.strokeGrowthExponent)
  );
  return (screenStroke * sizeMultiplier) / safeZoom;
}

/** Get stroke color based on device type */
export function getMarkerStrokeColor(isDesktop: boolean): string {
  const config = isDesktop ? DESKTOP_MARKER : MOBILE_MARKER;
  return config.strokeColor;
}
