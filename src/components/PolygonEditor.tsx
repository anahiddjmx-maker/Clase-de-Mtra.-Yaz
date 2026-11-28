import { Plus, RotateCcw, Trash2 } from 'lucide-react';
import { useRef, useState } from 'react';
import type { PolygonPoint } from '../types/studio';
import { CUSTOM_POLYGON_PRESETS } from '../utils/maskGeometry';

interface PolygonEditorProps {
  points: PolygonPoint[];
  onChange: (points: PolygonPoint[]) => void;
}

export function PolygonEditor({ points, onChange }: PolygonEditorProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [draggingIdx, setDraggingIdx] = useState<number | null>(null);
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);

  const toNormalized = (clientX: number, clientY: number): PolygonPoint => {
    const svg = svgRef.current;
    if (!svg) return { x: 0.5, y: 0.5 };
    const rect = svg.getBoundingClientRect();
    const x = Math.max(0.02, Math.min(0.98, (clientX - rect.left) / rect.width));
    const y = Math.max(0.02, Math.min(0.98, (clientY - rect.top) / rect.height));
    return { x: Number(x.toFixed(3)), y: Number(y.toFixed(3)) };
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (draggingIdx === null) return;
    const pt = toNormalized(e.clientX, e.clientY);
    const next = points.map((p, i) => (i === draggingIdx ? pt : p));
    onChange(next);
  };

  const handlePointerUp = () => {
    setDraggingIdx(null);
  };

  const insertMidpoint = (edgeIndex: number) => {
    const a = points[edgeIndex];
    const b = points[(edgeIndex + 1) % points.length];
    const mid: PolygonPoint = {
      x: Number(((a.x + b.x) / 2).toFixed(3)),
      y: Number(((a.y + b.y) / 2).toFixed(3)),
    };
    const next = [...points];
    next.splice(edgeIndex + 1, 0, mid);
    onChange(next);
    setSelectedIdx(edgeIndex + 1);
  };

  const removePoint = (idx: number) => {
    if (points.length <= 3) return;
    const next = points.filter((_, i) => i !== idx);
    onChange(next);
    setSelectedIdx(null);
  };

  const polygonAttr = points
    .map((p) => `${(p.x * 100).toFixed(1)},${(p.y * 100).toFixed(1)}`)
    .join(' ');

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between text-xs text-slate-400">
        <span>Vértices activos: <strong className="font-mono tabular-nums text-slate-200">{points.length}</strong></span>
        <div className="flex items-center gap-2">
          {selectedIdx !== null && points.length > 3 && (
            <button
              type="button"
              onClick={() => removePoint(selectedIdx)}
              className="text-rose-400 hover:text-rose-300 flex items-center gap-1 transition-colors"
              title="Eliminar vértice seleccionado"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Quitar</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              onChange(CUSTOM_POLYGON_PRESETS[0].points);
              setSelectedIdx(null);
            }}
            className="text-slate-400 hover:text-slate-200 flex items-center gap-1 transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Restablecer</span>
          </button>
        </div>
      </div>

      <div className="relative bg-[#0C0E12] border border-[#262B36] rounded-lg p-2">
        <svg
          ref={svgRef}
          viewBox="0 0 100 100"
          className="w-full aspect-square touch-none select-none cursor-crosshair"
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerLeave={handlePointerUp}
        >
          {/* Subtle coordinate grid */}
          <line x1="50" y1="0" x2="50" y2="100" stroke="#1E2430" strokeWidth="0.6" />
          <line x1="0" y1="50" x2="100" y2="50" stroke="#1E2430" strokeWidth="0.6" />
          <rect x="2" y="2" width="96" height="96" fill="none" stroke="#1E2430" strokeWidth="0.6" />

          {/* Polygon fill */}
          <polygon
            points={polygonAttr}
            fill="rgba(59, 130, 246, 0.22)"
            stroke="#3B82F6"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />

          {/* Edge midpoint buttons to add vertices */}
          {points.map((p, i) => {
            const next = points[(i + 1) % points.length];
            const mx = ((p.x + next.x) / 2) * 100;
            const my = ((p.y + next.y) / 2) * 100;
            return (
              <g
                key={`mid-${i}`}
                onClick={(e) => {
                  e.stopPropagation();
                  insertMidpoint(i);
                }}
                className="cursor-pointer opacity-60 hover:opacity-100"
              >
                <circle cx={mx} cy={my} r="2.6" fill="#181C24" stroke="#64748B" strokeWidth="0.9" />
                <line x1={mx - 1.1} y1={my} x2={mx + 1.1} y2={my} stroke="#CBD5E1" strokeWidth="0.8" />
                <line x1={mx} y1={my - 1.1} x2={mx} y2={my + 1.1} stroke="#CBD5E1" strokeWidth="0.8" />
              </g>
            );
          })}

          {/* Draggable vertices */}
          {points.map((p, i) => {
            const isSelected = selectedIdx === i || draggingIdx === i;
            return (
              <circle
                key={`pt-${i}`}
                cx={p.x * 100}
                cy={p.y * 100}
                r={isSelected ? 3.8 : 3.2}
                fill={isSelected ? '#F8FAFC' : '#3B82F6'}
                stroke="#0C0E12"
                strokeWidth="1.1"
                className="cursor-grab active:cursor-grabbing"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  (e.target as Element).setPointerCapture(e.pointerId);
                  setDraggingIdx(i);
                  setSelectedIdx(i);
                }}
                onDoubleClick={(e) => {
                  e.stopPropagation();
                  removePoint(i);
                }}
              />
            );
          })}
        </svg>
        <p className="mt-1.5 text-[11px] text-slate-500 flex items-center gap-1">
          <Plus className="w-3 h-3 shrink-0" />
          <span>Arrastra puntos · Clic en (+) para añadir · Doble clic para quitar</span>
        </p>
      </div>

      {/* Quick custom polygon presets */}
      <div className="grid grid-cols-3 gap-1.5">
        {CUSTOM_POLYGON_PRESETS.map((preset) => (
          <button
            key={preset.id}
            type="button"
            onClick={() => {
              onChange(preset.points);
              setSelectedIdx(null);
            }}
            className="px-2 py-1.5 text-xs font-medium rounded-md bg-[#181C24] border border-[#262B36] hover:border-[#3B82F6]/60 text-slate-300 hover:text-white transition-colors whitespace-nowrap truncate"
          >
            {preset.label}
          </button>
        ))}
      </div>
    </div>
  );
}
