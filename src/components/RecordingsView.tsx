import {
  ArrowLeft,
  Check,
  Download,
  Film,
  Loader2,
  Trash2,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import type {
  ExportFormat,
  ExportQuality,
  ExportScale,
  RecordingItem,
} from '../types/studio';
import { formatBytes, formatDuration, formatTimestamp } from '../utils/formatters';

interface RecordingsViewProps {
  recordings: RecordingItem[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  onRename: (id: string, name: string) => void;
  onDelete: (id: string) => void;
  onBackToStudio: () => void;
}

const EXPORT_FORMATS: {
  id: ExportFormat;
  label: string;
  codec: string;
  desc: string;
}[] = [
  { id: 'mp4', label: 'MP4', codec: 'H.264 + AAC', desc: 'Máxima compatibilidad universal' },
  { id: 'webm', label: 'WebM', codec: 'VP9 + Opus', desc: 'Ideal para web y peso reducido' },
  { id: 'mov', label: 'MOV', codec: 'QuickTime H.264', desc: 'Edición profesional y macOS' },
  { id: 'mkv', label: 'MKV', codec: 'Matroska H.264', desc: 'Contenedor robusto sin pérdidas' },
  { id: 'gif', label: 'GIF', codec: 'Paleta adaptativa', desc: 'Clips cortos sin sonido' },
  { id: 'mp3', label: 'MP3', codec: 'Audio estéreo', desc: 'Solo pista de audio mezclada' },
];

export function RecordingsView({
  recordings,
  selectedId,
  onSelect,
  onRename,
  onDelete,
  onBackToStudio,
}: RecordingsViewProps) {
  const activeItem =
    recordings.find((r) => r.id === selectedId) || recordings[0] || null;

  const [format, setFormat] = useState<ExportFormat>('mp4');
  const [quality, setQuality] = useState<ExportQuality>('balanced');
  const [scale, setScale] = useState<ExportScale>('original');
  const [isExporting, setIsExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);
  const [exportSuccess, setExportSuccess] = useState<string | null>(null);
  const [editingName, setEditingName] = useState('');

  useEffect(() => {
    if (activeItem) {
      setEditingName(activeItem.name);
      setExportError(null);
      setExportSuccess(null);
    }
  }, [activeItem?.id]);

  const triggerDownload = (blob: Blob, filename: string) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 5000);
  };

  const handleExport = async () => {
    if (!activeItem) return;
    setExportError(null);
    setExportSuccess(null);

    const safeName =
      (editingName.trim() || activeItem.name).replace(/[^a-zA-Z0-9_-]/g, '_') ||
      'grabacion';

    // Direct instant download if recording is already WebM and no transcoding/resize requested
    if (
      format === 'webm' &&
      quality === 'balanced' &&
      scale === 'original' &&
      activeItem.mimeType.includes('webm')
    ) {
      triggerDownload(activeItem.blob, `${safeName}.webm`);
      setExportSuccess(`Descargado como ${safeName}.webm`);
      return;
    }

    setIsExporting(true);
    try {
      const params = new URLSearchParams({
        format,
        quality,
        scale,
        filename: safeName,
      });

      const response = await fetch(`/api/transcode?${params.toString()}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/octet-stream',
        },
        body: activeItem.blob,
      });

      if (!response.ok) {
        let message = 'Error al convertir el video.';
        try {
          const data = await response.json();
          if (data?.error) message = data.error;
        } catch {
          // ignore parse error
        }
        throw new Error(message);
      }

      const outBlob = await response.blob();
      triggerDownload(outBlob, `${safeName}.${format}`);
      setExportSuccess(`Exportado como ${safeName}.${format} (${formatBytes(outBlob.size)})`);
    } catch (err) {
      setExportError(
        err instanceof Error ? err.message : 'No se pudo completar la exportación.'
      );
    } finally {
      setIsExporting(false);
    }
  };

  if (recordings.length === 0) {
    return (
      <div className="flex-1 flex items-center justify-center p-8 bg-[#0C0E12]">
        <div className="max-w-md w-full text-center space-y-4">
          <div className="w-12 h-12 rounded-xl bg-[#181C24] border border-[#262B36] flex items-center justify-center mx-auto text-slate-400">
            <Film className="w-6 h-6" />
          </div>
          <h2 className="text-lg font-semibold text-slate-100">
            Aún no hay grabaciones
          </h2>
          <p className="text-sm text-slate-400">
            Cuando detengas una captura en el estudio, aparecerá aquí lista para previsualizar y exportar a MP4, WebM, MOV, MKV, GIF o MP3.
          </p>
          <button
            type="button"
            onClick={onBackToStudio}
            className="px-4 py-2 rounded-md bg-[#3B82F6] hover:bg-blue-500 text-white text-xs font-semibold inline-flex items-center gap-2 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Volver al estudio</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 flex flex-col lg:flex-row min-h-0 bg-[#0C0E12]">
      {/* Left Recordings List */}
      <aside className="w-full lg:w-[300px] shrink-0 border-b lg:border-b-0 lg:border-r border-[#262B36] bg-[#12151B] flex flex-col min-h-0">
        <div className="px-4 py-3 border-b border-[#262B36] flex items-center justify-between">
          <h2 className="text-xs font-semibold text-slate-200">
            Clips grabados ({recordings.length})
          </h2>
          <button
            type="button"
            onClick={onBackToStudio}
            className="text-xs text-[#3B82F6] hover:text-blue-400 font-medium"
          >
            Nueva captura
          </button>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-[#262B36]">
          {recordings.map((item) => {
            const isSelected = activeItem?.id === item.id;
            return (
              <div
                key={item.id}
                onClick={() => onSelect(item.id)}
                className={`p-3.5 cursor-pointer transition-colors flex items-start justify-between gap-2 ${
                  isSelected
                    ? 'bg-[#181C24]'
                    : 'hover:bg-[#181C24]/50'
                }`}
              >
                <div className="min-w-0 space-y-1">
                  <p className="text-sm font-medium text-slate-100 truncate">
                    {item.name}
                  </p>
                  <div className="flex items-center gap-2 text-[11px] font-mono tabular-nums text-slate-400">
                    <span>{formatDuration(item.durationMs)}</span>
                    <span className="text-slate-600" aria-hidden="true">·</span>
                    <span>{item.width}×{item.height}</span>
                    <span className="text-slate-600" aria-hidden="true">·</span>
                    <span>{formatBytes(item.sizeBytes)}</span>
                  </div>
                  <p className="text-[11px] text-slate-500">
                    {formatTimestamp(item.createdAt)}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onDelete(item.id);
                  }}
                  title="Eliminar grabación"
                  className="p-1.5 text-slate-500 hover:text-rose-400 transition-colors shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            );
          })}
        </div>
      </aside>

      {/* Right Preview & Multi-format Export Studio */}
      {activeItem && (
        <div className="flex-1 flex flex-col lg:flex-row min-w-0 min-h-0">
          {/* Video Player Stage */}
          <div className="flex-1 p-5 flex flex-col min-w-0 min-h-0 gap-4">
            <div className="flex items-center justify-between gap-4">
              <input
                type="text"
                value={editingName}
                onChange={(e) => setEditingName(e.target.value)}
                onBlur={() => {
                  if (editingName.trim()) {
                    onRename(activeItem.id, editingName.trim());
                  }
                }}
                aria-label="Nombre de la grabación"
                className="bg-transparent border-b border-transparent focus:border-[#3B82F6] text-base font-semibold text-slate-100 focus:outline-none py-0.5 max-w-sm"
              />
              <div className="flex items-center gap-3 text-xs font-mono tabular-nums text-slate-400">
                <span>{activeItem.width}×{activeItem.height}</span>
                <span className="text-slate-600" aria-hidden="true">·</span>
                <span>{formatDuration(activeItem.durationMs)}</span>
                <span className="text-slate-600" aria-hidden="true">·</span>
                <span>{activeItem.hasAudio ? 'Con audio' : 'Sin audio'}</span>
              </div>
            </div>

            <div className="flex-1 min-h-0 rounded-lg border border-[#262B36] bg-[#080A0D] overflow-hidden flex items-center justify-center">
              <video
                key={activeItem.id}
                src={activeItem.url}
                controls
                className="w-full h-full max-h-full object-contain"
              />
            </div>
          </div>

          {/* Export Configuration Panel */}
          <div className="w-full lg:w-[348px] shrink-0 border-t lg:border-t-0 lg:border-l border-[#262B36] bg-[#12151B] p-5 flex flex-col justify-between gap-5 overflow-y-auto">
            <div className="space-y-5">
              <div>
                <h3 className="text-sm font-semibold text-slate-100">
                  Exportar video
                </h3>
                <p className="text-xs text-slate-400 mt-1">
                  Convierte y descarga tu grabación al formato que necesites.
                </p>
              </div>

              {/* Format Grid */}
              <div className="space-y-2">
                <span className="block text-xs font-medium text-slate-300">
                  Formato de salida
                </span>
                <div className="grid grid-cols-2 gap-2">
                  {EXPORT_FORMATS.map((f) => {
                    const active = format === f.id;
                    const disabled = f.id === 'mp3' && !activeItem.hasAudio;
                    return (
                      <button
                        key={f.id}
                        type="button"
                        disabled={disabled}
                        onClick={() => setFormat(f.id)}
                        className={`p-2.5 rounded-lg border text-left transition-colors disabled:opacity-40 ${
                          active
                            ? 'bg-[#3B82F6]/15 border-[#3B82F6] text-white'
                            : 'bg-[#181C24] border-[#262B36] text-slate-300 hover:border-slate-500'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-semibold">{f.label}</span>
                          <span className="text-[10px] font-mono text-slate-400">
                            {f.codec.split(' ')[0]}
                          </span>
                        </div>
                        <span className="block text-[11px] text-slate-400 mt-1 truncate">
                          {f.desc}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Quality */}
              <div className="space-y-2">
                <span className="block text-xs font-medium text-slate-300">
                  Compresión y calidad
                </span>
                <div className="grid grid-cols-3 gap-1.5">
                  {[
                    { id: 'high' as const, label: 'Alta' },
                    { id: 'balanced' as const, label: 'Equilibrada' },
                    { id: 'compact' as const, label: 'Compacta' },
                  ].map((q) => (
                    <button
                      key={q.id}
                      type="button"
                      onClick={() => setQuality(q.id)}
                      className={`py-1.5 px-2 rounded-md border text-xs font-medium transition-colors ${
                        quality === q.id
                          ? 'bg-[#3B82F6]/15 border-[#3B82F6] text-blue-300'
                          : 'bg-[#181C24] border-[#262B36] text-slate-300 hover:text-white'
                      }`}
                    >
                      {q.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Scale */}
              {format !== 'mp3' && (
                <div className="space-y-2">
                  <span className="block text-xs font-medium text-slate-300">
                    Escala de resolución
                  </span>
                  <div className="grid grid-cols-4 gap-1.5">
                    {[
                      { id: 'original' as const, label: 'Original' },
                      { id: '1080p' as const, label: '1080p' },
                      { id: '720p' as const, label: '720p' },
                      { id: '480p' as const, label: '480p' },
                    ].map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => setScale(s.id)}
                        className={`py-1.5 px-1.5 rounded-md border text-xs font-medium transition-colors ${
                          scale === s.id
                            ? 'bg-[#3B82F6]/15 border-[#3B82F6] text-blue-300'
                            : 'bg-[#181C24] border-[#262B36] text-slate-300 hover:text-white'
                        }`}
                      >
                        {s.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {exportError && (
                <div className="p-3 rounded-lg border border-rose-500/40 bg-rose-500/10 text-xs text-rose-300">
                  {exportError}
                </div>
              )}

              {exportSuccess && (
                <div className="p-3 rounded-lg border border-emerald-500/40 bg-emerald-500/10 text-xs text-emerald-300 flex items-center gap-2">
                  <Check className="w-4 h-4 shrink-0" />
                  <span>{exportSuccess}</span>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={handleExport}
              disabled={isExporting}
              className="w-full py-2.5 px-4 rounded-md bg-[#3B82F6] hover:bg-blue-500 disabled:opacity-60 text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors"
            >
              {isExporting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Convirtiendo a {format.toUpperCase()}...</span>
                </>
              ) : (
                <>
                  <Download className="w-4 h-4" />
                  <span>Exportar como {format.toUpperCase()}</span>
                </>
              )}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
