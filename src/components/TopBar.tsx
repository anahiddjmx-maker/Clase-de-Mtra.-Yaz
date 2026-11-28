import { Circle, Pause, Play, Square } from 'lucide-react';
import type { RecordingStatus } from '../types/studio';
import { formatDuration } from '../utils/formatters';

interface TopBarProps {
  activeView: 'studio' | 'recordings';
  onChangeView: (view: 'studio' | 'recordings') => void;
  recordingsCount: number;
  status: RecordingStatus;
  elapsedMs: number;
  onStartRecording: () => void;
  onPauseRecording: () => void;
  onResumeRecording: () => void;
  onStopRecording: () => void;
}

export function TopBar({
  activeView,
  onChangeView,
  recordingsCount,
  status,
  elapsedMs,
  onStartRecording,
  onPauseRecording,
  onResumeRecording,
  onStopRecording,
}: TopBarProps) {
  const isRecording = status === 'recording';
  const isPaused = status === 'paused';
  const isActive = isRecording || isPaused;

  return (
    <header className="h-14 shrink-0 border-b border-[#262B36] bg-[#12151B] px-6 flex items-center justify-between gap-8">
      {/* Zone 1: Single text element wordmark */}
      <span className="font-['Plus_Jakarta_Sans'] text-base font-semibold tracking-tight text-slate-100 whitespace-nowrap shrink-0">
        Captura Studio
      </span>

      {/* Zone 2: Clean single-line navigation tabs */}
      <nav className="flex items-center gap-6 text-sm font-medium" aria-label="Vistas principales">
        <button
          type="button"
          onClick={() => onChangeView('studio')}
          className={`py-1 transition-colors whitespace-nowrap shrink-0 border-b-2 ${
            activeView === 'studio'
              ? 'border-[#3B82F6] text-slate-100'
              : 'border-transparent text-slate-400 hover:text-slate-200'
          }`}
        >
          Estudio de captura
        </button>
        <button
          type="button"
          onClick={() => onChangeView('recordings')}
          className={`py-1 transition-colors whitespace-nowrap shrink-0 border-b-2 flex items-center gap-2 ${
            activeView === 'recordings'
              ? 'border-[#3B82F6] text-slate-100'
              : 'border-transparent text-slate-400 hover:text-slate-200'
          }`}
        >
          <span>Grabaciones y exportación</span>
          <span className="font-mono text-xs tabular-nums text-slate-400">
            ({recordingsCount})
          </span>
        </button>
      </nav>

      {/* Zone 3: Primary action / live recording controls */}
      <div className="flex items-center gap-3 shrink-0">
        {isActive ? (
          <div className="flex items-center gap-2">
            <div className="flex items-center gap-2 px-3 py-1.5 rounded-md bg-[#181C24] border border-[#262B36] text-xs font-mono tabular-nums text-slate-200 whitespace-nowrap shrink-0">
              {isRecording ? (
                <span className="w-2 h-2 rounded-full bg-[#E11D48] animate-pulse" aria-hidden="true" />
              ) : (
                <span className="w-2 h-2 rounded-full bg-amber-500" aria-hidden="true" />
              )}
              <span>{isRecording ? 'REC' : 'PAUSA'}</span>
              <span className="text-slate-500" aria-hidden="true">/</span>
              <span>{formatDuration(elapsedMs)}</span>
            </div>

            {isRecording ? (
              <button
                type="button"
                onClick={onPauseRecording}
                className="px-3 py-1.5 rounded-md bg-[#1E2430] hover:bg-[#283040] text-slate-100 text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
              >
                <Pause className="w-3.5 h-3.5" />
                <span>Pausar</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onResumeRecording}
                className="px-3 py-1.5 rounded-md bg-[#3B82F6] hover:bg-blue-500 text-white text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
              >
                <Play className="w-3.5 h-3.5" />
                <span>Reanudar</span>
              </button>
            )}

            <button
              type="button"
              onClick={onStopRecording}
              className="px-3.5 py-1.5 rounded-md bg-[#E11D48] hover:bg-rose-500 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
            >
              <Square className="w-3.5 h-3.5 fill-current" />
              <span>Detener</span>
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={onStartRecording}
            disabled={status === 'countdown'}
            className="px-4 py-2 rounded-md bg-[#E11D48] hover:bg-rose-500 disabled:opacity-50 text-white text-xs font-semibold flex items-center gap-2 transition-colors whitespace-nowrap shrink-0"
          >
            <Circle className="w-3.5 h-3.5 fill-current" />
            <span>{status === 'countdown' ? 'Iniciando...' : 'Iniciar grabación'}</span>
          </button>
        )}
      </div>
    </header>
  );
}
