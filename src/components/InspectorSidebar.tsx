import {
  Camera,
  Crop,
  FlipHorizontal,
  Lock,
  Mic,
  MicOff,
  Monitor,
  RefreshCw,
  Sliders,
  Unlock,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useState } from 'react';
import type {
  AudioConfig,
  CameraConfig,
  CropAspectRatio,
  DeviceLists,
  MaskShape,
  RecordingStatus,
  ScreenConfig,
} from '../types/studio';
import { buildMaskSvgPath } from '../utils/maskGeometry';
import { PolygonEditor } from './PolygonEditor';

interface InspectorSidebarProps {
  devices: DeviceLists;
  isRefreshingDevices: boolean;
  onRefreshDevices: () => void;
  screenConfig: ScreenConfig;
  onChangeScreenConfig: (updater: (prev: ScreenConfig) => ScreenConfig) => void;
  cameraConfig: CameraConfig;
  onChangeCameraConfig: (updater: (prev: CameraConfig) => CameraConfig) => void;
  audioConfig: AudioConfig;
  onChangeAudioConfig: (updater: (prev: AudioConfig) => AudioConfig) => void;
  micLevel: number;
  systemLevel: number;
  hasDisplayAudio: boolean;
  status: RecordingStatus;
  onSelectDisplaySource: () => void;
}

type InspectorTab = 'sources' | 'mask' | 'settings';

const MASK_OPTIONS: { id: MaskShape; label: string }[] = [
  { id: 'circle', label: 'Circular' },
  { id: 'rounded-square', label: 'Cuadrada' },
  { id: 'hexagon', label: 'Hexágono' },
  { id: 'octagon', label: 'Octágono' },
  { id: 'diamond', label: 'Rombo' },
  { id: 'triangle', label: 'Triángulo' },
  { id: 'star', label: 'Estrella' },
  { id: 'polygon', label: 'N-Lados' },
  { id: 'custom', label: 'Libre' },
];

const CROP_ASPECTS: { id: CropAspectRatio; label: string }[] = [
  { id: 'free', label: 'Libre' },
  { id: '16:9', label: '16:9' },
  { id: '9:16', label: '9:16' },
  { id: '4:3', label: '4:3' },
  { id: '1:1', label: '1:1' },
];

const BORDER_COLORS = ['#FFFFFF', '#3B82F6', '#E11D48', '#10B981', '#F59E0B', '#0F172A'];

function MaskThumbnail({ shape }: { shape: MaskShape }) {
  const previewCfg: CameraConfig = {
    enabled: true,
    demoMode: false,
    deviceId: '',
    mirror: false,
    x: 0,
    y: 0,
    width: 0.2,
    height: 0.2,
    lockAspect: true,
    opacity: 1,
    maskShape: shape,
    cornerRadius: shape === 'rounded-square' ? 14 : 0,
    polygonSides: 5,
    polygonRotation: 0,
    starInset: 0.45,
    customPoints: [
      { x: 0.5, y: 0.06 },
      { x: 0.94, y: 0.25 },
      { x: 0.8, y: 0.92 },
      { x: 0.2, y: 0.92 },
      { x: 0.06, y: 0.25 },
    ],
    borderWidth: 0,
    borderColor: '#FFFFFF',
  };

  const d = buildMaskSvgPath(previewCfg);
  return (
    <svg viewBox="0 0 100 100" className="w-6 h-6 mx-auto">
      <path d={d} fill="currentColor" />
    </svg>
  );
}

export function InspectorSidebar({
  devices,
  isRefreshingDevices,
  onRefreshDevices,
  screenConfig,
  onChangeScreenConfig,
  cameraConfig,
  onChangeCameraConfig,
  audioConfig,
  onChangeAudioConfig,
  micLevel,
  systemLevel,
  hasDisplayAudio,
  status,
  onSelectDisplaySource,
}: InspectorSidebarProps) {
  const [activeTab, setActiveTab] = useState<InspectorTab>('sources');
  const isLocked = status !== 'idle';

  const applyCropAspect = (ratio: CropAspectRatio) => {
    const aspectMap: Record<CropAspectRatio, number | null> = {
      free: null,
      '16:9': 16 / 9,
      '9:16': 9 / 16,
      '4:3': 4 / 3,
      '1:1': 1,
    };
    const target = aspectMap[ratio];
    onChangeScreenConfig((prev) => {
      if (!target) {
        return { ...prev, cropAspectRatio: ratio };
      }
      // Assume 16:9 display base for normalized calculation
      const baseAspect = 16 / 9;
      let w = prev.cropRect.width;
      let h = (w * baseAspect) / target;
      if (h > 0.9) {
        h = 0.85;
        w = (h * target) / baseAspect;
      }
      const x = Math.min(prev.cropRect.x, 1 - w);
      const y = Math.min(prev.cropRect.y, 1 - h);
      return {
        ...prev,
        cropAspectRatio: ratio,
        cropRect: { x, y, width: w, height: h },
      };
    });
  };

  const snapCameraCorner = (pos: 'tl' | 'tr' | 'center' | 'bl' | 'br') => {
    const margin = 0.03;
    onChangeCameraConfig((prev) => {
      switch (pos) {
        case 'tl':
          return { ...prev, x: margin, y: margin };
        case 'tr':
          return { ...prev, x: Math.max(0, 1 - prev.width - margin), y: margin };
        case 'bl':
          return { ...prev, x: margin, y: Math.max(0, 1 - prev.height - margin) };
        case 'br':
          return {
            ...prev,
            x: Math.max(0, 1 - prev.width - margin),
            y: Math.max(0, 1 - prev.height - margin),
          };
        case 'center':
          return {
            ...prev,
            x: Math.max(0, (1 - prev.width) / 2),
            y: Math.max(0, (1 - prev.height) / 2),
          };
      }
    });
  };

  const scalePercent = Math.round(cameraConfig.width * 100);

  return (
    <aside className="w-full lg:w-[348px] shrink-0 border-t lg:border-t-0 lg:border-l border-[#262B36] bg-[#12151B] flex flex-col min-h-0">
      {/* Segmented Inspector Tabs */}
      <div className="p-3 border-b border-[#262B36] shrink-0">
        <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-[#0C0E12]">
          <button
            type="button"
            onClick={() => setActiveTab('sources')}
            className={`py-1.5 px-2 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
              activeTab === 'sources'
                ? 'bg-[#181C24] text-slate-100'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Fuentes
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('mask')}
            className={`py-1.5 px-2 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
              activeTab === 'mask'
                ? 'bg-[#181C24] text-slate-100'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Cámara y máscara
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('settings')}
            className={`py-1.5 px-2 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
              activeTab === 'settings'
                ? 'bg-[#181C24] text-slate-100'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Grabación
          </button>
        </div>
      </div>

      {/* Scrollable Tab Body */}
      <div className="flex-1 overflow-y-auto divide-y divide-[#262B36]">
        {activeTab === 'sources' && (
          <>
            {/* Screen Capture Mode */}
            <section className="p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold text-slate-200 flex items-center gap-2">
                  <Monitor className="w-3.5 h-3.5 text-[#3B82F6]" />
                  <span>Captura de pantalla</span>
                </h3>
                <button
                  type="button"
                  onClick={onSelectDisplaySource}
                  disabled={isLocked}
                  className="text-xs text-[#3B82F6] hover:text-blue-400 disabled:opacity-50 font-medium"
                >
                  Seleccionar fuente
                </button>
              </div>

              <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-[#0C0E12]">
                <button
                  type="button"
                  disabled={isLocked}
                  onClick={() =>
                    onChangeScreenConfig((prev) => ({
                      ...prev,
                      captureMode: 'display',
                      previewCroppedOnly: false,
                    }))
                  }
                  className={`py-1.5 px-2 rounded-md text-xs font-medium flex items-center justify-center gap-1.5 transition-colors ${
                    screenConfig.captureMode === 'display'
                      ? 'bg-[#181C24] text-white'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Monitor className="w-3.5 h-3.5" />
                  <span>Pantalla / Ventana</span>
                </button>
                <button
                  type="button"
                  disabled={isLocked}
                  onClick={() =>
                    onChangeScreenConfig((prev) => ({
                      ...prev,
                      captureMode: 'crop',
                      previewCroppedOnly: false,
                    }))
                  }
                  className={`py-1.5 px-2 rounded-md text-xs font-medium flex items-center justify-center gap-1.5 transition-colors ${
                    screenConfig.captureMode === 'crop'
                      ? 'bg-[#181C24] text-white'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Crop className="w-3.5 h-3.5" />
                  <span>Área personalizada</span>
                </button>
              </div>

              {screenConfig.captureMode === 'crop' && (
                <div className="space-y-2 pt-1">
                  <div className="flex items-center justify-between text-xs text-slate-400">
                    <span>Proporción de recorte</span>
                    <span className="font-mono tabular-nums text-slate-300">
                      {Math.round(screenConfig.cropRect.width * 100)}% ×{' '}
                      {Math.round(screenConfig.cropRect.height * 100)}%
                    </span>
                  </div>
                  <div className="grid grid-cols-5 gap-1">
                    {CROP_ASPECTS.map((a) => (
                      <button
                        key={a.id}
                        type="button"
                        disabled={isLocked}
                        onClick={() => applyCropAspect(a.id)}
                        className={`py-1 rounded text-xs font-medium border transition-colors ${
                          screenConfig.cropAspectRatio === a.id
                            ? 'bg-[#3B82F6]/15 border-[#3B82F6] text-blue-300'
                            : 'bg-[#181C24] border-[#262B36] text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        {a.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </section>

            {/* Camera Source */}
            <section className="p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold text-slate-200 flex items-center gap-2">
                  <Camera className="w-3.5 h-3.5 text-[#3B82F6]" />
                  <span>Cámara</span>
                </h3>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={onRefreshDevices}
                    title="Actualizar dispositivos"
                    className="p-1 text-slate-400 hover:text-slate-200 transition-colors"
                  >
                    <RefreshCw
                      className={`w-3.5 h-3.5 ${isRefreshingDevices ? 'animate-spin' : ''}`}
                    />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onChangeCameraConfig((prev) => ({
                        ...prev,
                        enabled: !prev.enabled,
                      }))
                    }
                    className={`px-2.5 py-1 rounded text-xs font-medium transition-colors ${
                      cameraConfig.enabled
                        ? 'bg-[#3B82F6] text-white'
                        : 'bg-[#181C24] text-slate-400 hover:text-slate-200 border border-[#262B36]'
                    }`}
                  >
                    {cameraConfig.enabled ? 'Activa' : 'Apagada'}
                  </button>
                </div>
              </div>

              <div className="space-y-2">
                <label className="block text-xs text-slate-400" htmlFor="camera-select">
                  Dispositivo de video
                </label>
                <select
                  id="camera-select"
                  value={cameraConfig.deviceId}
                  onChange={(e) =>
                    onChangeCameraConfig((prev) => ({
                      ...prev,
                      deviceId: e.target.value,
                      demoMode: false,
                    }))
                  }
                  className="w-full px-2.5 py-2 rounded-md bg-[#181C24] border border-[#262B36] text-xs text-slate-200 focus:outline-none focus:border-[#3B82F6]"
                >
                  <option value="">Cámara predeterminada del equipo</option>
                  {devices.cameras.map((cam, idx) => (
                    <option key={cam.deviceId || idx} value={cam.deviceId}>
                      {cam.label || `Cámara ${idx + 1}`}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center justify-between gap-2 pt-1">
                <button
                  type="button"
                  onClick={() =>
                    onChangeCameraConfig((prev) => ({ ...prev, mirror: !prev.mirror }))
                  }
                  className={`flex-1 py-1.5 px-2.5 rounded-md border text-xs font-medium flex items-center justify-center gap-1.5 transition-colors ${
                    cameraConfig.mirror
                      ? 'bg-[#3B82F6]/15 border-[#3B82F6] text-blue-300'
                      : 'bg-[#181C24] border-[#262B36] text-slate-300 hover:text-white'
                  }`}
                >
                  <FlipHorizontal className="w-3.5 h-3.5" />
                  <span>Efecto espejo</span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    onChangeCameraConfig((prev) => ({
                      ...prev,
                      enabled: true,
                      demoMode: !prev.demoMode,
                    }))
                  }
                  className={`flex-1 py-1.5 px-2.5 rounded-md border text-xs font-medium transition-colors ${
                    cameraConfig.demoMode
                      ? 'bg-amber-500/15 border-amber-500/60 text-amber-300'
                      : 'bg-[#181C24] border-[#262B36] text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {cameraConfig.demoMode ? 'Modo virtual activo' : 'Cámara virtual'}
                </button>
              </div>
            </section>

            {/* Audio Sources */}
            <section className="p-4 space-y-4">
              <h3 className="text-xs font-semibold text-slate-200 flex items-center gap-2">
                <Volume2 className="w-3.5 h-3.5 text-[#3B82F6]" />
                <span>Fuentes de audio</span>
              </h3>

              {/* Microphone Channel */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-slate-300 flex items-center gap-1.5">
                    {audioConfig.micEnabled && !audioConfig.micMuted ? (
                      <Mic className="w-3.5 h-3.5 text-emerald-400" />
                    ) : (
                      <MicOff className="w-3.5 h-3.5 text-slate-500" />
                    )}
                    <span>Micrófono</span>
                  </span>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-[11px] tabular-nums text-slate-400">
                      {Math.round(audioConfig.micGain * 100)}%
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        onChangeAudioConfig((prev) => ({
                          ...prev,
                          micEnabled: !prev.micEnabled,
                        }))
                      }
                      className={`px-2 py-0.5 rounded text-[11px] font-medium transition-colors ${
                        audioConfig.micEnabled
                          ? 'bg-emerald-600/20 text-emerald-300 border border-emerald-500/40'
                          : 'bg-[#181C24] text-slate-400 border border-[#262B36]'
                      }`}
                    >
                      {audioConfig.micEnabled ? 'Activo' : 'Desactivado'}
                    </button>
                  </div>
                </div>

                <select
                  aria-label="Seleccionar micrófono"
                  value={audioConfig.micDeviceId}
                  onChange={(e) =>
                    onChangeAudioConfig((prev) => ({
                      ...prev,
                      micDeviceId: e.target.value,
                    }))
                  }
                  className="w-full px-2.5 py-1.5 rounded-md bg-[#181C24] border border-[#262B36] text-xs text-slate-200 focus:outline-none focus:border-[#3B82F6]"
                >
                  <option value="">Micrófono predeterminado del equipo</option>
                  {devices.microphones.map((mic, idx) => (
                    <option key={mic.deviceId || idx} value={mic.deviceId}>
                      {mic.label || `Micrófono ${idx + 1}`}
                    </option>
                  ))}
                </select>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      onChangeAudioConfig((prev) => ({
                        ...prev,
                        micMuted: !prev.micMuted,
                      }))
                    }
                    className="p-1.5 rounded bg-[#181C24] border border-[#262B36] text-slate-300 hover:text-white"
                    title={audioConfig.micMuted ? 'Reactivar micrófono' : 'Silenciar micrófono'}
                  >
                    {audioConfig.micMuted ? (
                      <MicOff className="w-3.5 h-3.5 text-rose-400" />
                    ) : (
                      <Mic className="w-3.5 h-3.5" />
                    )}
                  </button>
                  <input
                    type="range"
                    min={0}
                    max={150}
                    value={Math.round(audioConfig.micGain * 100)}
                    onChange={(e) =>
                      onChangeAudioConfig((prev) => ({
                        ...prev,
                        micGain: Number(e.target.value) / 100,
                      }))
                    }
                    className="studio-slider flex-1"
                  />
                </div>

                {/* Live Mic VU Meter */}
                <div className="h-1.5 w-full rounded-full bg-[#0C0E12] overflow-hidden">
                  <div
                    className="h-full bg-emerald-500 transition-[width] duration-75"
                    style={{ width: `${Math.round(micLevel * 100)}%` }}
                  />
                </div>
              </div>

              {/* System Audio Channel */}
              <div className="space-y-2 pt-2 border-t border-[#262B36]/60">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-slate-300 flex items-center gap-1.5">
                    {audioConfig.systemAudioEnabled && !audioConfig.systemMuted ? (
                      <Volume2 className="w-3.5 h-3.5 text-[#3B82F6]" />
                    ) : (
                      <VolumeX className="w-3.5 h-3.5 text-slate-500" />
                    )}
                    <span>Audio del equipo</span>
                  </span>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-[11px] tabular-nums text-slate-400">
                      {Math.round(audioConfig.systemGain * 100)}%
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        onChangeAudioConfig((prev) => ({
                          ...prev,
                          systemAudioEnabled: !prev.systemAudioEnabled,
                        }))
                      }
                      className={`px-2 py-0.5 rounded text-[11px] font-medium transition-colors ${
                        audioConfig.systemAudioEnabled
                          ? 'bg-[#3B82F6]/20 text-blue-300 border border-[#3B82F6]/40'
                          : 'bg-[#181C24] text-slate-400 border border-[#262B36]'
                      }`}
                    >
                      {audioConfig.systemAudioEnabled ? 'Incluido' : 'Excluido'}
                    </button>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      onChangeAudioConfig((prev) => ({
                        ...prev,
                        systemMuted: !prev.systemMuted,
                      }))
                    }
                    className="p-1.5 rounded bg-[#181C24] border border-[#262B36] text-slate-300 hover:text-white"
                    title={
                      audioConfig.systemMuted
                        ? 'Reactivar audio del equipo'
                        : 'Silenciar audio del equipo'
                    }
                  >
                    {audioConfig.systemMuted ? (
                      <VolumeX className="w-3.5 h-3.5 text-rose-400" />
                    ) : (
                      <Volume2 className="w-3.5 h-3.5" />
                    )}
                  </button>
                  <input
                    type="range"
                    min={0}
                    max={150}
                    value={Math.round(audioConfig.systemGain * 100)}
                    onChange={(e) =>
                      onChangeAudioConfig((prev) => ({
                        ...prev,
                        systemGain: Number(e.target.value) / 100,
                      }))
                    }
                    className="studio-slider flex-1"
                  />
                </div>

                <div className="h-1.5 w-full rounded-full bg-[#0C0E12] overflow-hidden">
                  <div
                    className="h-full bg-[#3B82F6] transition-[width] duration-75"
                    style={{ width: `${Math.round(systemLevel * 100)}%` }}
                  />
                </div>

                <p className="text-[11px] text-slate-500 leading-snug">
                  {hasDisplayAudio
                    ? 'Pista de audio del sistema detectada y activa.'
                    : 'Marca "Compartir audio" al elegir la pestaña o pantalla del equipo.'}
                </p>
              </div>

              {devices.speakers.length > 0 && (
                <div className="space-y-1.5 pt-2 border-t border-[#262B36]/60">
                  <label className="block text-xs text-slate-400" htmlFor="speaker-select">
                    Salida de audio detectada
                  </label>
                  <select
                    id="speaker-select"
                    value={audioConfig.outputDeviceId}
                    onChange={(e) =>
                      onChangeAudioConfig((prev) => ({
                        ...prev,
                        outputDeviceId: e.target.value,
                      }))
                    }
                    className="w-full px-2.5 py-1.5 rounded-md bg-[#181C24] border border-[#262B36] text-xs text-slate-200 focus:outline-none focus:border-[#3B82F6]"
                  >
                    <option value="">Salida predeterminada</option>
                    {devices.speakers.map((spk, idx) => (
                      <option key={spk.deviceId || idx} value={spk.deviceId}>
                        {spk.label || `Salida ${idx + 1}`}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </section>
          </>
        )}

        {activeTab === 'mask' && (
          <>
            {/* Mask Shape Picker */}
            <section className="p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold text-slate-200">
                  Forma de máscara
                </h3>
                {!cameraConfig.enabled && (
                  <button
                    type="button"
                    onClick={() =>
                      onChangeCameraConfig((prev) => ({ ...prev, enabled: true }))
                    }
                    className="text-xs text-[#3B82F6] hover:text-blue-400 font-medium"
                  >
                    Activar cámara
                  </button>
                )}
              </div>

              <div className="grid grid-cols-3 gap-1.5">
                {MASK_OPTIONS.map((m) => {
                  const active = cameraConfig.maskShape === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() =>
                        onChangeCameraConfig((prev) => ({
                          ...prev,
                          maskShape: m.id,
                          enabled: true,
                        }))
                      }
                      className={`p-2 rounded-lg border text-center space-y-1 transition-colors ${
                        active
                          ? 'bg-[#3B82F6]/15 border-[#3B82F6] text-blue-300'
                          : 'bg-[#181C24] border-[#262B36] text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      <MaskThumbnail shape={m.id} />
                      <span className="block text-[11px] font-medium whitespace-nowrap truncate">
                        {m.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Contextual Mask Parameters */}
            <section className="p-4 space-y-3">
              <h3 className="text-xs font-semibold text-slate-200">
                Ajustes de máscara
              </h3>

              {cameraConfig.maskShape === 'rounded-square' && (
                <div className="space-y-1.5">
                  <div className="flex justify-between text-xs">
                    <span className="text-slate-400">Redondez de esquinas</span>
                    <span className="font-mono tabular-nums text-slate-200">
                      {cameraConfig.cornerRadius}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={50}
                    value={cameraConfig.cornerRadius}
                    onChange={(e) =>
                      onChangeCameraConfig((prev) => ({
                        ...prev,
                        cornerRadius: Number(e.target.value),
                      }))
                    }
                    className="studio-slider w-full"
                  />
                </div>
              )}

              {cameraConfig.maskShape === 'polygon' && (
                <div className="space-y-1.5">
                  <div className="flex justify-between text-xs">
                    <span className="text-slate-400">Número de lados</span>
                    <span className="font-mono tabular-nums text-slate-200">
                      {cameraConfig.polygonSides}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={3}
                    max={12}
                    step={1}
                    value={cameraConfig.polygonSides}
                    onChange={(e) =>
                      onChangeCameraConfig((prev) => ({
                        ...prev,
                        polygonSides: Number(e.target.value),
                      }))
                    }
                    className="studio-slider w-full"
                  />
                </div>
              )}

              {cameraConfig.maskShape === 'star' && (
                <div className="space-y-1.5">
                  <div className="flex justify-between text-xs">
                    <span className="text-slate-400">Profundidad de puntas</span>
                    <span className="font-mono tabular-nums text-slate-200">
                      {Math.round(cameraConfig.starInset * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={25}
                    max={75}
                    value={Math.round(cameraConfig.starInset * 100)}
                    onChange={(e) =>
                      onChangeCameraConfig((prev) => ({
                        ...prev,
                        starInset: Number(e.target.value) / 100,
                      }))
                    }
                    className="studio-slider w-full"
                  />
                </div>
              )}

              {cameraConfig.maskShape !== 'circle' &&
                cameraConfig.maskShape !== 'rounded-square' &&
                cameraConfig.maskShape !== 'custom' && (
                  <div className="space-y-1.5">
                    <div className="flex justify-between text-xs">
                      <span className="text-slate-400">Rotación</span>
                      <span className="font-mono tabular-nums text-slate-200">
                        {cameraConfig.polygonRotation}°
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={360}
                      value={cameraConfig.polygonRotation}
                      onChange={(e) =>
                        onChangeCameraConfig((prev) => ({
                          ...prev,
                          polygonRotation: Number(e.target.value),
                        }))
                      }
                      className="studio-slider w-full"
                    />
                  </div>
                )}

              {cameraConfig.maskShape !== 'circle' &&
                cameraConfig.maskShape !== 'rounded-square' && (
                  <div className="space-y-1.5">
                    <div className="flex justify-between text-xs">
                      <span className="text-slate-400">Suavizado de vértices</span>
                      <span className="font-mono tabular-nums text-slate-200">
                        {cameraConfig.cornerRadius}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={45}
                      value={cameraConfig.cornerRadius}
                      onChange={(e) =>
                        onChangeCameraConfig((prev) => ({
                          ...prev,
                          cornerRadius: Number(e.target.value),
                        }))
                      }
                      className="studio-slider w-full"
                    />
                  </div>
                )}

              {cameraConfig.maskShape === 'custom' && (
                <PolygonEditor
                  points={cameraConfig.customPoints}
                  onChange={(pts) =>
                    onChangeCameraConfig((prev) => ({ ...prev, customPoints: pts }))
                  }
                />
              )}

              {cameraConfig.maskShape === 'circle' && (
                <p className="text-xs text-slate-400">
                  La máscara circular adapta su elipse si desbloqueas la proporción o mantiene un círculo perfecto con proporción fija.
                </p>
              )}
            </section>

            {/* Opacity, Size, Position & Border */}
            <section className="p-4 space-y-4">
              <div className="space-y-1.5">
                <div className="flex justify-between text-xs">
                  <span className="text-slate-300 font-medium">Opacidad de cámara</span>
                  <span className="font-mono tabular-nums text-slate-200">
                    {Math.round(cameraConfig.opacity * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={10}
                  max={100}
                  value={Math.round(cameraConfig.opacity * 100)}
                  onChange={(e) =>
                    onChangeCameraConfig((prev) => ({
                      ...prev,
                      opacity: Number(e.target.value) / 100,
                    }))
                  }
                  className="studio-slider w-full"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-300 font-medium">Tamaño</span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        onChangeCameraConfig((prev) => ({
                          ...prev,
                          lockAspect: !prev.lockAspect,
                        }))
                      }
                      className="text-slate-400 hover:text-slate-200 flex items-center gap-1"
                      title="Bloquear proporción al redimensionar"
                    >
                      {cameraConfig.lockAspect ? (
                        <Lock className="w-3 h-3 text-[#3B82F6]" />
                      ) : (
                        <Unlock className="w-3 h-3" />
                      )}
                      <span>{cameraConfig.lockAspect ? 'Fija' : 'Libre'}</span>
                    </button>
                    <span className="font-mono tabular-nums text-slate-200">
                      {scalePercent}%
                    </span>
                  </div>
                </div>
                <input
                  type="range"
                  min={10}
                  max={65}
                  value={scalePercent}
                  onChange={(e) => {
                    const nextW = Number(e.target.value) / 100;
                    onChangeCameraConfig((prev) => {
                      const ratio = prev.height / Math.max(0.05, prev.width);
                      const nextH = prev.lockAspect ? nextW * ratio : prev.height;
                      return {
                        ...prev,
                        width: nextW,
                        height: Math.min(0.95, nextH),
                        x: Math.min(prev.x, 1 - nextW),
                        y: Math.min(prev.y, 1 - Math.min(0.95, nextH)),
                      };
                    });
                  }}
                  className="studio-slider w-full"
                />
              </div>

              <div className="space-y-1.5">
                <span className="block text-xs text-slate-400">Anclaje rápido</span>
                <div className="grid grid-cols-5 gap-1">
                  {[
                    { id: 'tl' as const, label: 'Sup. I' },
                    { id: 'tr' as const, label: 'Sup. D' },
                    { id: 'center' as const, label: 'Centro' },
                    { id: 'bl' as const, label: 'Inf. I' },
                    { id: 'br' as const, label: 'Inf. D' },
                  ].map((pos) => (
                    <button
                      key={pos.id}
                      type="button"
                      onClick={() => snapCameraCorner(pos.id)}
                      className="py-1.5 rounded bg-[#181C24] border border-[#262B36] hover:border-slate-500 text-[11px] font-medium text-slate-300 hover:text-white transition-colors"
                    >
                      {pos.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2 pt-2 border-t border-[#262B36]/60">
                <div className="flex justify-between text-xs">
                  <span className="text-slate-400">Grosor de borde</span>
                  <span className="font-mono tabular-nums text-slate-200">
                    {cameraConfig.borderWidth} px
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={8}
                  value={cameraConfig.borderWidth}
                  onChange={(e) =>
                    onChangeCameraConfig((prev) => ({
                      ...prev,
                      borderWidth: Number(e.target.value),
                    }))
                  }
                  className="studio-slider w-full"
                />
                {cameraConfig.borderWidth > 0 && (
                  <div className="flex items-center gap-2 pt-1">
                    {BORDER_COLORS.map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() =>
                          onChangeCameraConfig((prev) => ({ ...prev, borderColor: c }))
                        }
                        aria-label={`Color de borde ${c}`}
                        className={`w-5 h-5 rounded-full border-2 transition-transform ${
                          cameraConfig.borderColor === c
                            ? 'border-[#3B82F6] scale-110'
                            : 'border-[#262B36]'
                        }`}
                        style={{ backgroundColor: c }}
                      />
                    ))}
                  </div>
                )}
              </div>
            </section>
          </>
        )}

        {activeTab === 'settings' && (
          <section className="p-4 space-y-4">
            <h3 className="text-xs font-semibold text-slate-200 flex items-center gap-2">
              <Sliders className="w-3.5 h-3.5 text-[#3B82F6]" />
              <span>Parámetros de grabación</span>
            </h3>

            <div className="space-y-2">
              <span className="block text-xs text-slate-400">Resolución de salida</span>
              <div className="grid grid-cols-2 gap-1.5">
                {[
                  { id: 'source' as const, label: 'Original' },
                  { id: '1440p' as const, label: '1440p QHD' },
                  { id: '1080p' as const, label: '1080p FHD' },
                  { id: '720p' as const, label: '720p HD' },
                ].map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    disabled={isLocked}
                    onClick={() =>
                      onChangeScreenConfig((prev) => ({ ...prev, resolution: r.id }))
                    }
                    className={`py-1.5 px-2 rounded-md border text-xs font-medium transition-colors ${
                      screenConfig.resolution === r.id
                        ? 'bg-[#3B82F6]/15 border-[#3B82F6] text-blue-300'
                        : 'bg-[#181C24] border-[#262B36] text-slate-300 hover:text-white'
                    }`}
                  >
                    {r.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <span className="block text-xs text-slate-400">Frecuencia de fotogramas</span>
              <div className="grid grid-cols-2 gap-1.5">
                {([30, 60] as const).map((fps) => (
                  <button
                    key={fps}
                    type="button"
                    disabled={isLocked}
                    onClick={() =>
                      onChangeScreenConfig((prev) => ({ ...prev, fps }))
                    }
                    className={`py-1.5 px-2 rounded-md border text-xs font-mono tabular-nums font-medium transition-colors ${
                      screenConfig.fps === fps
                        ? 'bg-[#3B82F6]/15 border-[#3B82F6] text-blue-300'
                        : 'bg-[#181C24] border-[#262B36] text-slate-300 hover:text-white'
                    }`}
                  >
                    {fps} FPS
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <span className="block text-xs text-slate-400">Calidad de captura (Bitrate)</span>
              <div className="grid grid-cols-3 gap-1.5">
                {[
                  { val: 4 as const, label: '4 Mbps' },
                  { val: 8 as const, label: '8 Mbps' },
                  { val: 16 as const, label: '16 Mbps' },
                ].map((b) => (
                  <button
                    key={b.val}
                    type="button"
                    disabled={isLocked}
                    onClick={() =>
                      onChangeScreenConfig((prev) => ({ ...prev, bitrateMbps: b.val }))
                    }
                    className={`py-1.5 px-2 rounded-md border text-xs font-mono tabular-nums font-medium transition-colors ${
                      screenConfig.bitrateMbps === b.val
                        ? 'bg-[#3B82F6]/15 border-[#3B82F6] text-blue-300'
                        : 'bg-[#181C24] border-[#262B36] text-slate-300 hover:text-white'
                    }`}
                  >
                    {b.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <span className="block text-xs text-slate-400">Cuenta atrás inicial</span>
              <div className="grid grid-cols-3 gap-1.5">
                {([0, 3, 5] as const).map((sec) => (
                  <button
                    key={sec}
                    type="button"
                    disabled={isLocked}
                    onClick={() =>
                      onChangeScreenConfig((prev) => ({
                        ...prev,
                        countdownSeconds: sec,
                      }))
                    }
                    className={`py-1.5 px-2 rounded-md border text-xs font-medium transition-colors ${
                      screenConfig.countdownSeconds === sec
                        ? 'bg-[#3B82F6]/15 border-[#3B82F6] text-blue-300'
                        : 'bg-[#181C24] border-[#262B36] text-slate-300 hover:text-white'
                    }`}
                  >
                    {sec === 0 ? 'Inmediata' : `${sec} seg`}
                  </button>
                ))}
              </div>
            </div>
          </section>
        )}
      </div>
    </aside>
  );
}
