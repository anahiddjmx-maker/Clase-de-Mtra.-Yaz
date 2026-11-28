import {
  Camera,
  CameraOff,
  Circle,
  Crop,
  Mic,
  MicOff,
  Pause,
  Play,
  Square,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type {
  AudioConfig,
  CameraConfig,
  RecordingStatus,
  ScreenConfig,
} from '../types/studio';
import { formatBytes, formatDuration } from '../utils/formatters';

interface TransportBarProps {
  status: RecordingStatus;
  elapsedMs: number;
  estimatedBytes: number;
  micLevel: number;
  systemLevel: number;
  cameraConfig: CameraConfig;
  onToggleCamera: () => void;
  audioConfig: AudioConfig;
  onToggleMicMute: () => void;
  onToggleSystemMute: () => void;
  screenConfig: ScreenConfig;
  onToggleCropMode: () => void;
  onStartRecording: () => void;
  onPauseRecording: () => void;
  onResumeRecording: () => void;
  onStopRecording: () => void;
}

export function TransportBar({
  status,
  elapsedMs,
  estimatedBytes,
  micLevel,
  systemLevel,
  cameraConfig,
  onToggleCamera,
  audioConfig,
  onToggleMicMute,
  onToggleSystemMute,
  screenConfig,
  onToggleCropMode,
  onStartRecording,
  onPauseRecording,
  onResumeRecording,
  onStopRecording,
}: TransportBarProps) {
  const isRecording = status === 'recording';
  const isPaused = status === 'paused';
  const isActive = isRecording || isPaused;

  return (
    <div className="h-14 shrink-0 border-t border-[#262B36] bg-[#12151B] px-5 flex items-center justify-between gap-4">
      {/* Left: Quick Source Toggles & Live Levels */}
      <div className="flex items-center gap-2 min-w-0">
        <button
          type="button"
          onClick={onToggleMicMute}
          className={`px-2.5 py-1.5 rounded-md border text-xs font-medium flex items-center gap-2 transition-colors whitespace-nowrap ${
            audioConfig.micEnabled && !audioConfig.micMuted
              ? 'bg-[#181C24] border-[#262B36] text-slate-200 hover:border-slate-500'
              : 'bg-[#181C24]/50 border-[#262B36] text-slate-500'
          }`}
        >
          {audioConfig.micEnabled && !audioConfig.micMuted ? (
            <Mic className="w-3.5 h-3.5 text-emerald-400" />
          ) : (
            <MicOff className="w-3.5 h-3.5 text-rose-400" />
          )}
          <span className="hidden sm:inline">Mic</span>
          <span className="w-10 h-1.5 rounded-full bg-[#0C0E12] overflow-hidden inline-block">
            <span
              className="block h-full bg-emerald-500 transition-[width] duration-75"
              style={{ width: `${Math.round(micLevel * 100)}%` }}
            />
          </span>
        </button>

        <button
          type="button"
          onClick={onToggleSystemMute}
          className={`px-2.5 py-1.5 rounded-md border text-xs font-medium flex items-center gap-2 transition-colors whitespace-nowrap ${
            audioConfig.systemAudioEnabled && !audioConfig.systemMuted
              ? 'bg-[#181C24] border-[#262B36] text-slate-200 hover:border-slate-500'
              : 'bg-[#181C24]/50 border-[#262B36] text-slate-500'
          }`}
        >
          {audioConfig.systemAudioEnabled && !audioConfig.systemMuted ? (
            <Volume2 className="w-3.5 h-3.5 text-[#3B82F6]" />
          ) : (
            <VolumeX className="w-3.5 h-3.5 text-rose-400" />
          )}
          <span className="hidden sm:inline">Equipo</span>
          <span className="w-10 h-1.5 rounded-full bg-[#0C0E12] overflow-hidden inline-block">
            <span
              className="block h-full bg-[#3B82F6] transition-[width] duration-75"
              style={{ width: `${Math.round(systemLevel * 100)}%` }}
            />
          </span>
        </button>

        <button
          type="button"
          onClick={onToggleCamera}
          className={`px-2.5 py-1.5 rounded-md border text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap ${
            cameraConfig.enabled
              ? 'bg-[#3B82F6]/15 border-[#3B82F6] text-blue-300'
              : 'bg-[#181C24] border-[#262B36] text-slate-400 hover:text-slate-200'
          }`}
        >
          {cameraConfig.enabled ? (
            <Camera className="w-3.5 h-3.5" />
          ) : (
            <CameraOff className="w-3.5 h-3.5" />
          )}
          <span className="hidden md:inline">Cámara</span>
        </button>

        <button
          type="button"
          disabled={isActive}
          onClick={onToggleCropMode}
          className={`px-2.5 py-1.5 rounded-md border text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap disabled:opacity-50 ${
            screenConfig.captureMode === 'crop'
              ? 'bg-[#3B82F6]/15 border-[#3B82F6] text-blue-300'
              : 'bg-[#181C24] border-[#262B36] text-slate-400 hover:text-slate-200'
          }`}
        >
          <Crop className="w-3.5 h-3.5" />
          <span className="hidden md:inline">Recorte</span>
        </button>
      </div>

      {/* Center: Transport Controls */}
      <div className="flex items-center gap-2 shrink-0">
        {!isActive ? (
          <button
            type="button"
            onClick={onStartRecording}
            disabled={status === 'countdown'}
            className="px-4 py-2 rounded-md bg-[#E11D48] hover:bg-rose-500 disabled:opacity-50 text-white text-xs font-semibold flex items-center gap-2 transition-colors whitespace-nowrap"
          >
            <Circle className="w-3.5 h-3.5 fill-current" />
            <span>Grabar</span>
          </button>
        ) : (
          <>
            {isRecording ? (
              <button
                type="button"
                onClick={onPauseRecording}
                className="px-3.5 py-2 rounded-md bg-[#181C24] border border-[#262B36] hover:border-slate-500 text-slate-100 text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap"
              >
                <Pause className="w-3.5 h-3.5" />
                <span>Pausar</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onResumeRecording}
                className="px-3.5 py-2 rounded-md bg-[#3B82F6] hover:bg-blue-500 text-white text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap"
              >
                <Play className="w-3.5 h-3.5" />
                <span>Reanudar</span>
              </button>
            )}

            <button
              type="button"
              onClick={onStopRecording}
              className="px-4 py-2 rounded-md bg-[#E11D48] hover:bg-rose-500 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <Square className="w-3.5 h-3.5 fill-current" />
              <span>Detener</span>
            </button>
          </>
        )}
      </div>

      {/* Right: Elapsed Time & Size */}
      <div className="flex items-center gap-3 font-mono text-xs tabular-nums text-slate-300 shrink-0">
        <span>{formatDuration(elapsedMs)}</span>
        <span className="text-slate-600" aria-hidden="true">·</span>
        <span className="text-slate-400">{formatBytes(estimatedBytes)}</span>
      </div>
    </div>
  );
}
