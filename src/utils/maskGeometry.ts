import type { CameraConfig, PolygonPoint } from '../types/studio';

export interface RectBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface PolygonPreset {
  id: string;
  label: string;
  points: PolygonPoint[];
}

export const CUSTOM_POLYGON_PRESETS: PolygonPreset[] = [
  {
    id: 'shield',
    label: 'Escudo',
    points: [
      { x: 0.5, y: 0.04 },
      { x: 0.92, y: 0.16 },
      { x: 0.86, y: 0.62 },
      { x: 0.5, y: 0.96 },
      { x: 0.14, y: 0.62 },
      { x: 0.08, y: 0.16 },
    ],
  },
  {
    id: 'trapezoid',
    label: 'Trapezoide',
    points: [
      { x: 0.16, y: 0.1 },
      { x: 0.84, y: 0.1 },
      { x: 0.96, y: 0.9 },
      { x: 0.04, y: 0.9 },
    ],
  },
  {
    id: 'parallelogram',
    label: 'Inclinado',
    points: [
      { x: 0.18, y: 0.08 },
      { x: 0.96, y: 0.08 },
      { x: 0.82, y: 0.92 },
      { x: 0.04, y: 0.92 },
    ],
  },
  {
    id: 'chevron',
    label: 'Flecha',
    points: [
      { x: 0.06, y: 0.12 },
      { x: 0.72, y: 0.12 },
      { x: 0.96, y: 0.5 },
      { x: 0.72, y: 0.88 },
      { x: 0.06, y: 0.88 },
      { x: 0.24, y: 0.5 },
    ],
  },
  {
    id: 'cross',
    label: 'Cruz',
    points: [
      { x: 0.34, y: 0.05 },
      { x: 0.66, y: 0.05 },
      { x: 0.66, y: 0.34 },
      { x: 0.95, y: 0.34 },
      { x: 0.95, y: 0.66 },
      { x: 0.66, y: 0.66 },
      { x: 0.66, y: 0.95 },
      { x: 0.34, y: 0.95 },
      { x: 0.34, y: 0.66 },
      { x: 0.05, y: 0.66 },
      { x: 0.05, y: 0.34 },
      { x: 0.34, y: 0.34 },
    ],
  },
];

export function generateRegularPolygonPoints(
  sides: number,
  rotationDeg: number
): PolygonPoint[] {
  const count = Math.max(3, Math.min(12, Math.round(sides)));
  const radOffset = ((rotationDeg - 90) * Math.PI) / 180;
  const pts: PolygonPoint[] = [];
  for (let i = 0; i < count; i++) {
    const angle = radOffset + (i * 2 * Math.PI) / count;
    pts.push({
      x: 0.5 + 0.48 * Math.cos(angle),
      y: 0.5 + 0.48 * Math.sin(angle),
    });
  }
  return pts;
}

export function generateStarPoints(
  spikes: number,
  rotationDeg: number,
  innerRatio: number
): PolygonPoint[] {
  const count = Math.max(4, Math.min(10, spikes)) * 2;
  const radOffset = ((rotationDeg - 90) * Math.PI) / 180;
  const outerR = 0.48;
  const innerR = outerR * Math.max(0.25, Math.min(0.8, innerRatio));
  const pts: PolygonPoint[] = [];
  for (let i = 0; i < count; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const angle = radOffset + (i * Math.PI) / (count / 2);
    pts.push({
      x: 0.5 + r * Math.cos(angle),
      y: 0.5 + r * Math.sin(angle),
    });
  }
  return pts;
}

export function getEffectivePolygonPoints(camera: CameraConfig): PolygonPoint[] {
  switch (camera.maskShape) {
    case 'triangle':
      return generateRegularPolygonPoints(3, camera.polygonRotation);
    case 'diamond':
      return generateRegularPolygonPoints(4, camera.polygonRotation);
    case 'hexagon':
      return generateRegularPolygonPoints(6, camera.polygonRotation);
    case 'octagon':
      return generateRegularPolygonPoints(8, camera.polygonRotation);
    case 'star':
      return generateStarPoints(5, camera.polygonRotation, camera.starInset);
    case 'polygon':
      return generateRegularPolygonPoints(camera.polygonSides, camera.polygonRotation);
    case 'custom':
      return camera.customPoints.length >= 3
        ? camera.customPoints
        : CUSTOM_POLYGON_PRESETS[0].points;
    default:
      return [];
  }
}

/**
 * Draws a closed polygon path with optional rounded vertices (0..50%).
 */
function tracePolygonPath(
  ctx: CanvasRenderingContext2D,
  points: { x: number; y: number }[],
  cornerSmoothness: number
) {
  if (points.length < 3) return;
  const ratio = Math.max(0, Math.min(0.45, (cornerSmoothness / 100) * 0.85));

  if (ratio <= 0.01) {
    ctx.moveTo(points[0].x, points[0].y);
    for (let i = 1; i < points.length; i++) {
      ctx.lineTo(points[i].x, points[i].y);
    }
    ctx.closePath();
    return;
  }

  const n = points.length;
  for (let i = 0; i < n; i++) {
    const prev = points[(i - 1 + n) % n];
    const curr = points[i];
    const next = points[(i + 1) % n];

    const v1x = prev.x - curr.x;
    const v1y = prev.y - curr.y;
    const v2x = next.x - curr.x;
    const v2y = next.y - curr.y;

    const p1x = curr.x + v1x * ratio;
    const p1y = curr.y + v1y * ratio;
    const p2x = curr.x + v2x * ratio;
    const p2y = curr.y + v2y * ratio;

    if (i === 0) {
      ctx.moveTo(p1x, p1y);
    } else {
      ctx.lineTo(p1x, p1y);
    }
    ctx.quadraticCurveTo(curr.x, curr.y, p2x, p2y);
  }
  ctx.closePath();
}

export function buildMaskPath(
  ctx: CanvasRenderingContext2D,
  rect: RectBox,
  camera: CameraConfig
) {
  const { x, y, width, height } = rect;
  ctx.beginPath();

  if (camera.maskShape === 'circle') {
    const cx = x + width / 2;
    const cy = y + height / 2;
    ctx.ellipse(cx, cy, width / 2, height / 2, 0, 0, Math.PI * 2);
    ctx.closePath();
    return;
  }

  if (camera.maskShape === 'rounded-square') {
    const maxR = Math.min(width, height) / 2;
    const radius = maxR * (Math.max(0, Math.min(50, camera.cornerRadius)) / 50);
    if (typeof ctx.roundRect === 'function') {
      ctx.roundRect(x, y, width, height, radius);
    } else {
      ctx.moveTo(x + radius, y);
      ctx.lineTo(x + width - radius, y);
      ctx.quadraticCurveTo(x + width, y, x + width, y + radius);
      ctx.lineTo(x + width, y + height - radius);
      ctx.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
      ctx.lineTo(x + radius, y + height);
      ctx.quadraticCurveTo(x, y + height, x, y + height - radius);
      ctx.lineTo(x, y + radius);
      ctx.quadraticCurveTo(x, y, x + radius, y);
      ctx.closePath();
    }
    return;
  }

  const normalized = getEffectivePolygonPoints(camera);
  const absPoints = normalized.map((pt) => ({
    x: x + pt.x * width,
    y: y + pt.y * height,
  }));

  tracePolygonPath(ctx, absPoints, camera.cornerRadius);
}

/**
 * Generates an SVG path string (in a 0..100 viewBox) for crisp UI thumbnails and border previews.
 */
export function buildMaskSvgPath(camera: CameraConfig): string {
  if (camera.maskShape === 'circle') {
    return 'M 50,2 A 48,48 0 1,1 49.99,2 Z';
  }
  if (camera.maskShape === 'rounded-square') {
    const r = Math.min(48, (camera.cornerRadius / 50) * 48);
    return [
      `M ${2 + r},2`,
      `H ${98 - r}`,
      `Q 98,2 98,${2 + r}`,
      `V ${98 - r}`,
      `Q 98,98 ${98 - r},98`,
      `H ${2 + r}`,
      `Q 2,98 2,${98 - r}`,
      `V ${2 + r}`,
      `Q 2,2 ${2 + r},2 Z`,
    ].join(' ');
  }
  const pts = getEffectivePolygonPoints(camera).map((p) => ({
    x: p.x * 100,
    y: p.y * 100,
  }));
  if (pts.length < 3) return '';
  const ratio = Math.max(0, Math.min(0.45, (camera.cornerRadius / 100) * 0.85));
  if (ratio <= 0.01) {
    return (
      pts
        .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x.toFixed(2)},${p.y.toFixed(2)}`)
        .join(' ') + ' Z'
    );
  }
  const n = pts.length;
  const cmds: string[] = [];
  for (let i = 0; i < n; i++) {
    const prev = pts[(i - 1 + n) % n];
    const curr = pts[i];
    const next = pts[(i + 1) % n];
    const p1x = curr.x + (prev.x - curr.x) * ratio;
    const p1y = curr.y + (prev.y - curr.y) * ratio;
    const p2x = curr.x + (next.x - curr.x) * ratio;
    const p2y = curr.y + (next.y - curr.y) * ratio;
    cmds.push(`${i === 0 ? 'M' : 'L'} ${p1x.toFixed(2)},${p1y.toFixed(2)}`);
    cmds.push(`Q ${curr.x.toFixed(2)},${curr.y.toFixed(2)} ${p2x.toFixed(2)},${p2y.toFixed(2)}`);
  }
  cmds.push('Z');
  return cmds.join(' ');
}
