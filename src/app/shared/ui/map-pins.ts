import type { PinKind } from '../../core/map/map-geo';

const COLORS: Record<PinKind, { fill: string; cross: string; stroke: string }> = {
  garde: { fill: '#3F5A36', cross: '#FFFFFF', stroke: '#FFFFFF' },
  ouverte: { fill: '#0F1110', cross: '#C8F000', stroke: '#FFFFFF' },
  fermee: { fill: '#CFD3D7', cross: '#5E656B', stroke: '#FFFFFF' },
  a_confirmer: { fill: '#FFFFFF', cross: '#5E656B', stroke: '#5E656B' },
};

/** Dessine un repère (goutte + croix) sur un canvas : la forme et le symbole portent le statut, pas seulement la couleur. */
export function drawPin(kind: PinKind, scale = 1, selected = false): ImageData {
  const w = Math.round(48 * scale);
  const h = Math.round(60 * scale);
  const px = 2; // rendu à 2x
  const c = document.createElement('canvas');
  c.width = w * px;
  c.height = h * px;
  const g = c.getContext('2d') as CanvasRenderingContext2D;
  g.scale(px * scale, px * scale);
  const col = COLORS[kind];
  g.beginPath();
  g.moveTo(24, 58);
  g.bezierCurveTo(24, 58, 6, 38, 6, 22);
  g.arc(24, 22, 18, Math.PI, 0, false);
  g.bezierCurveTo(42, 38, 24, 58, 24, 58);
  g.closePath();
  g.fillStyle = col.fill;
  g.fill();
  g.lineWidth = selected ? 4 : 2.5;
  g.strokeStyle = selected ? '#C8F000' : col.stroke;
  if (kind === 'a_confirmer') g.setLineDash([4, 3]);
  g.stroke();
  g.setLineDash([]);
  g.fillStyle = col.cross;
  if (kind === 'a_confirmer') {
    g.font = 'bold 22px Inter, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('?', 24, 23);
  } else {
    g.fillRect(21, 12, 6, 20);
    g.fillRect(14, 19, 20, 6);
  }
  return g.getImageData(0, 0, c.width, c.height);
}

export const PIN_KINDS: readonly PinKind[] = ['garde', 'ouverte', 'fermee', 'a_confirmer'];
