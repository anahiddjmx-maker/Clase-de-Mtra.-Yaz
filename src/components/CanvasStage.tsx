import { Camera, Crop, Eye, Monitor, Sparkles, X } from 'lucide-react';
import type { RefObject } from 'react';
import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  CameraConfig,
  CropAspectRatio,
  CropRect,
  RecordingStatus,
  ScreenConfig,
} from '../types/studio';

interface CanvasStageProps {
  previewCanvasRef: RefObject<HTMLCanvasElement | null>;
  screenConfig: ScreenConfig;
  onChangeScreenConfig: (updater: (prev: ScreenConfig) => ScreenConfig) => void;
  cameraConfig: CameraConfig;
  onChangeCameraConfig: (updater: (prev: CameraConfig) => CameraConfig) => void;
  hasDisplayStream: boolean;
  displayInfo: { width: number; height: number; hasAudio: boolean; label: string } | null;
  status: RecordingStatus;
  countdownValue: number;
  onSelectDisplaySource: () => void;
  onCancelCountdown: () => void;
}

type HandleDir = 'move' | 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w';

interface BoxRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

const ASPECT_VALUES: Record<CropAspectRatio, number | null> = {
  free: null,
  '16:9': 16 / 9,
  '9:16': 9 / 16,
  '4:3': 4 / 3,
  '1:1': 1,
};

export function CanvasStage({
  previewCanvasRef,
  screenConfig,
  onChangeScreenConfig,
  cameraConfig,
  onChangeCameraConfig,
  hasDisplayStream,
  displayInfo,
  status,
  countdownValue,
  onSelectDisplaySource,
  onCancelCountdown,
}: CanvasStageProps) {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const [canvasBounds, setCanvasBounds] = useState<BoxRect>({
    x: 0,
    y: 0,
    width: 960,
    height: 540,
  });

  const [snapGuide, setSnapGuide] = useState<{ x: boolean; y: boolean }>({
    x: false,
    y: false,
  });

  const isEditingCrop =
    screenConfig.captureMode === 'crop' &&
    !screenConfig.previewCroppedOnly &&
    status === 'idle';

  // Compute exact rendered pixel rectangle of the preview <canvas> inside stageRef
  const measureCanvas = useCallback(() => {
    const stage = stageRef.current;
    const canvas = previewCanvasRef.current;
    if (!stage || !canvas) return;

    const stageRect = stage.getBoundingClientRect();
    const cw = canvas.width || 1920;
    const ch = canvas.height || 1080;
    const stageAspect = stageRect.width / Math.max(1, stageRect.height);
    const canvasAspect = cw / Math.max(1, ch);

    let drawW = stageRect.width;
    let drawH = stageRect.height;

    if (canvasAspect > stageAspect) {
      drawW = stageRect.width;
      drawH = drawW / canvasAspect;
    } else {
      drawH = stageRect.height;
      drawW = drawH * canvasAspect;
    }

    const offsetX = (stageRect.width - drawW) / 2;
    const offsetY = (stageRect.height - drawH) / 2;

    setCanvasBounds({
      x: offsetX,
      y: offsetY,
      width: drawW,
      height: drawH,
    });
  }, [previewCanvasRef]);

  useEffect(() => {
    measureCanvas();
    const observer = new ResizeObserver(measureCanvas);
    if (stageRef.current) observer.observe(stageRef.current);
    const timer = window.setInterval(measureCanvas, 250);
    return () => {
      observer.disconnect();
      clearInterval(timer);
    };
  }, [measureCanvas]);

  // Helper: active coordinate box for camera overlay inside canvasBounds
  const cropRegionInBounds: BoxRect = isEditingCrop
    ? {
        x: canvasBounds.x + screenConfig.cropRect.x * canvasBounds.width,
        y: canvasBounds.y + screenConfig.cropRect.y * canvasBounds.height,
        width: screenConfig.cropRect.width * canvasBounds.width,
        height: screenConfig.cropRect.height * canvasBounds.height,
      }
    : canvasBounds;

  // Generic pointer drag/resize handler for Camera
  const startCameraInteraction = (e: React.PointerEvent, dir: HandleDir) => {
    e.stopPropagation();
    e.preventDefault();
    const startX = e.clientX;
    const startY = e.clientY;
    const initCam = { ...cameraConfig };
    const region = { ...cropRegionInBounds };

    const onMove = (ev: PointerEvent) => {
      const dx = (ev.clientX - startX) / Math.max(1, region.width);
      const dy = (ev.clientY - startY) / Math.max(1, region.height);

      if (dir === 'move') {
        let nx = initCam.x + dx;
        let ny = initCam.y + dy;

        // Magnetic center / edge snapping
        const centerX = nx + initCam.width / 2;
        const centerY = ny + initCam.height / 2;
        let snapX = false;
        let snapY = false;

        if (Math.abs(centerX - 0.5) < 0.015) {
          nx = 0.5 - initCam.width / 2;
          snapX = true;
        }
        if (Math.abs(centerY - 0.5) < 0.015) {
          ny = 0.5 - initCam.height / 2;
          snapY = true;
        }
        if (Math.abs(nx - 0.02) < 0.012) nx = 0.02;
        if (Math.abs(nx + initCam.width - 0.98) < 0.012) nx = 0.98 - initCam.width;
        if (Math.abs(ny - 0.02) < 0.012) ny = 0.02;
        if (Math.abs(ny + initCam.height - 0.98) < 0.012) ny = 0.98 - initCam.height;

        setSnapGuide({ x: snapX, y: snapY });

        nx = Math.max(0, Math.min(1 - initCam.width, nx));
        ny = Math.max(0, Math.min(1 - initCam.height, ny));

        onChangeCameraConfig((prev) => ({ ...prev, x: nx, y: ny }));
        return;
      }

      let x = initCam.x;
      let y = initCam.y;
      let w = initCam.width;
      let h = initCam.height;
      const minSize = 0.08;

      if (dir.includes('e')) {
        w = Math.max(minSize, Math.min(1 - x, initCam.width + dx));
      }
      if (dir.includes('s')) {
        h = Math.max(minSize, Math.min(1 - y, initCam.height + dy));
      }
      if (dir.includes('w')) {
        const nextW = Math.max(minSize, initCam.width - dx);
        const maxMove = initCam.x + initCam.width - minSize;
        x = Math.max(0, Math.min(maxMove, initCam.x + dx));
        w = initCam.x + initCam.width - x;
        if (w < minSize) w = minSize;
        void nextW;
      }
      if (dir.includes('n')) {
        const maxMove = initCam.y + initCam.height - minSize;
        y = Math.max(0, Math.min(maxMove, initCam.y + dy));
        h = initCam.y + initCam.height - y;
        if (h < minSize) h = minSize;
      }

      if (initCam.lockAspect && region.width > 0 && region.height > 0) {
        const targetPixelRatio = (initCam.width * region.width) / Math.max(1, initCam.height * region.height);
        if (dir === 'n' || dir === 's') {
          w = (h * region.height * targetPixelRatio) / region.width;
        } else {
          h = (w * region.width) / (targetPixelRatio * region.height);
        }
        if (x + w > 1) w = 1 - x;
        if (y + h > 1) h = 1 - y;
      }

      onChangeCameraConfig((prev) => ({
        ...prev,
        x,
        y,
        width: w,
        height: h,
      }));
    };

    const onUp = () => {
      setSnapGuide({ x: false, y: false });
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  // Generic pointer drag/resize handler for Crop Area
  const startCropInteraction = (e: React.PointerEvent, dir: HandleDir) => {
    e.stopPropagation();
    e.preventDefault();
    const startX = e.clientX;
    const startY = e.clientY;
    const initCrop: CropRect = { ...screenConfig.cropRect };
    const bounds = { ...canvasBounds };
    const lockedAspect = ASPECT_VALUES[screenConfig.cropAspectRatio];
    const canvasAspect = bounds.width / Math.max(1, bounds.height);

    const onMove = (ev: PointerEvent) => {
      const dx = (ev.clientX - startX) / Math.max(1, bounds.width);
      const dy = (ev.clientY - startY) / Math.max(1, bounds.height);

      if (dir === 'move') {
        const nx = Math.max(0, Math.min(1 - initCrop.width, initCrop.x + dx));
        const ny = Math.max(0, Math.min(1 - initCrop.height, initCrop.y + dy));
        onChangeScreenConfig((prev) => ({
          ...prev,
          cropRect: { ...prev.cropRect, x: nx, y: ny },
        }));
        return;
      }

      let x = initCrop.x;
      let y = initCrop.y;
      let w = initCrop.width;
      let h = initCrop.height;
      const minFrac = 0.1;

      if (dir.includes('e')) {
        w = Math.max(minFrac, Math.min(1 - x, initCrop.width + dx));
      }
      if (dir.includes('s')) {
        h = Math.max(minFrac, Math.min(1 - y, initCrop.height + dy));
      }
      if (dir.includes('w')) {
        const maxX = initCrop.x + initCrop.width - minFrac;
        x = Math.max(0, Math.min(maxX, initCrop.x + dx));
        w = initCrop.x + initCrop.width - x;
      }
      if (dir.includes('n')) {
        const maxY = initCrop.y + initCrop.height - minFrac;
        y = Math.max(0, Math.min(maxY, initCrop.y + dy));
        h = initCrop.y + initCrop.height - y;
      }

      if (lockedAspect) {
        // normalized ratio = (w * bounds.width) / (h * bounds.height) = lockedAspect
        if (dir === 'n' || dir === 's') {
          w = (h * lockedAspect) / canvasAspect;
        } else {
          h = (w * canvasAspect) / lockedAspect;
        }
        if (x + w > 1) {
          w = 1 - x;
          h = (w * canvasAspect) / lockedAspect;
        }
        if (y + h > 1) {
          h = 1 - y;
          w = (h * lockedAspect) / canvasAspect;
        }
      }

      onChangeScreenConfig((prev) => ({
        ...prev,
        cropRect: { x, y, width: w, height: h },
      }));
    };

    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const srcW = displayInfo?.width || 1920;
  const srcH = displayInfo?.height || 1080;
  const cropPxW = Math.round(screenConfig.cropRect.width * srcW);
  const cropPxH = Math.round(screenConfig.cropRect.height * srcH);

  const camPixelRect: BoxRect = {
    x: cropRegionInBounds.x + cameraConfig.x * cropRegionInBounds.width,
    y: cropRegionInBounds.y + cameraConfig.y * cropRegionInBounds.height,
    width: cameraConfig.width * cropRegionInBounds.width,
    height: cameraConfig.height * cropRegionInBounds.height,
  };

  const handlePositions: { dir: HandleDir; cls: string; cursor: string }[] = [
    { dir: 'nw', cls: '-top-1.5 -left-1.5', cursor: 'nwse-resize' },
    { dir: 'n', cls: '-top-1.5 left-1/2 -translate-x-1/2', cursor: 'ns-resize' },
    { dir: 'ne', cls: '-top-1.5 -right-1.5', cursor: 'nesw-resize' },
    { dir: 'e', cls: 'top-1/2 -right-1.5 -translate-y-1/2', cursor: 'ew-resize' },
    { dir: 'se', cls: '-bottom-1.5 -right-1.5', cursor: 'nwse-resize' },
    { dir: 's', cls: '-bottom-1.5 left-1/2 -translate-x-1/2', cursor: 'ns-resize' },
    { dir: 'sw', cls: '-bottom-1.5 -left-1.5', cursor: 'nesw-resize' },
    { dir: 'w', cls: 'top-1/2 -left-1.5 -translate-y-1/2', cursor: 'ew-resize' },
  ];

  return (
    <div className="flex-1 flex flex-col min-w-0 min-h-0 bg-[#0C0E12] p-4 gap-3">
      {/* Contextual Stage Action Bar (only shows relevant active tools) */}
      <div className="flex items-center justify-between gap-4 text-xs">
        <div className="flex items-center gap-3 text-slate-400 min-w-0">
          <span className="font-medium text-slate-200 whitespace-nowrap">
            {hasDisplayStream ? displayInfo?.label : 'Lienzo de composición'}
          </span>
          <span className="text-slate-600" aria-hidden="true">·</span>
          <span className="font-mono tabular-nums whitespace-nowrap">
            {screenConfig.captureMode === 'crop'
              ? `Recorte ${cropPxW} × ${cropPxH} px`
              : `${srcW} × ${srcH} px`}
          </span>
          <span className="text-slate-600" aria-hidden="true">·</span>
          <span className="font-mono tabular-nums whitespace-nowrap">{screenConfig.fps} fps</span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {screenConfig.captureMode === 'crop' && status === 'idle' && (
            <button
              type="button"
              onClick={() =>
                onChangeScreenConfig((prev) => ({
                  ...prev,
                  previewCroppedOnly: !prev.previewCroppedOnly,
                }))
              }
              className={`px-3 py-1.5 rounded-md border text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                screenConfig.previewCroppedOnly
                  ? 'bg-[#3B82F6]/15 border-[#3B82F6] text-blue-300'
                  : 'bg-[#181C24] border-[#262B36] text-slate-300 hover:text-white'
              }`}
            >
              <Eye className="w-3.5 h-3.5" />
              <span>
                {screenConfig.previewCroppedOnly ? 'Editar área de recorte' : 'Previsualizar recorte'}
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={onSelectDisplaySource}
            disabled={status !== 'idle'}
            className="px-3 py-1.5 rounded-md bg-[#181C24] border border-[#262B36] hover:border-slate-500 disabled:opacity-50 text-slate-200 text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap"
          >
            <Monitor className="w-3.5 h-3.5" />
            <span>{hasDisplayStream ? 'Cambiar pantalla / ventana' : 'Elegir pantalla o ventana'}</span>
          </button>
        </div>
      </div>

      {/* Main Live Stage */}
      <div
        ref={stageRef}
        className="relative flex-1 min-h-0 rounded-lg border border-[#262B36] bg-[#080A0D] overflow-hidden select-none"
      >
        {/* Compositor Output Preview Canvas */}
        <canvas
          ref={previewCanvasRef}
          className="absolute inset-0 w-full h-full object-contain pointer-events-none"
        />

        {/* Snap center lines when dragging camera */}
        {snapGuide.x && (
          <div
            className="absolute top-0 bottom-0 w-px bg-[#3B82F6]/80 pointer-events-none"
            style={{
              left: cropRegionInBounds.x + cropRegionInBounds.width / 2,
            }}
          />
        )}
        {snapGuide.y && (
          <div
            className="absolute left-0 right-0 h-px bg-[#3B82F6]/80 pointer-events-none"
            style={{
              top: cropRegionInBounds.y + cropRegionInBounds.height / 2,
            }}
          />
        )}

        {/* Interactive Crop Area Marquee */}
        {isEditingCrop && (
          <div
            onPointerDown={(e) => startCropInteraction(e, 'move')}
            className="absolute border-2 border-dashed border-[#3B82F6] cursor-move"
            style={{
              left: cropRegionInBounds.x,
              top: cropRegionInBounds.y,
              width: cropRegionInBounds.width,
              height: cropRegionInBounds.height,
            }}
          >
            <div className="absolute -top-7 left-0 px-2 py-0.5 rounded bg-[#3B82F6] text-white text-[11px] font-mono tabular-nums whitespace-nowrap flex items-center gap-1.5 pointer-events-none">
              <Crop className="w-3 h-3" />
              <span>{cropPxW} × {cropPxH} px</span>
            </div>

            {handlePositions.map(({ dir, cls, cursor }) => (
              <div
                key={`crop-${dir}`}
                onPointerDown={(e) => startCropInteraction(e, dir)}
                className={`absolute w-3 h-3 bg-white border-2 border-[#3B82F6] rounded-sm ${cls}`}
                style={{ cursor }}
              />
            ))}
          </div>
        )}

        {/* Interactive Draggable & Resizable Camera Overlay Hitbox */}
        {cameraConfig.enabled && (
          <div
            onPointerDown={(e) => startCameraInteraction(e, 'move')}
            title="Arrastra para mover la cámara o usa las esquinas para redimensionar"
            className="absolute group border border-transparent hover:border-[#3B82F6]/80 transition-colors cursor-grab active:cursor-grabbing"
            style={{
              left: camPixelRect.x,
              top: camPixelRect.y,
              width: camPixelRect.width,
              height: camPixelRect.height,
            }}
          >
            <div className="opacity-0 group-hover:opacity-100 transition-opacity">
              <div className="absolute -top-6 left-0 px-1.5 py-0.5 rounded bg-[#181C24]/95 border border-[#262B36] text-[10px] font-mono tabular-nums text-slate-200 whitespace-nowrap pointer-events-none">
                Cámara · {Math.round(cameraConfig.opacity * 100)}%
              </div>
              {handlePositions.map(({ dir, cls, cursor }) => (
                <div
                  key={`cam-${dir}`}
                  onPointerDown={(e) => startCameraInteraction(e, dir)}
                  className={`absolute w-2.5 h-2.5 bg-white border border-[#3B82F6] rounded-xs ${cls}`}
                  style={{ cursor }}
                />
              ))}
            </div>
          </div>
        )}

        {/* Empty / Onboarding overlay when neither screen nor camera is active */}
        {!hasDisplayStream && !cameraConfig.enabled && status === 'idle' && (
          <div className="absolute inset-0 flex items-center justify-center p-6 pointer-events-none">
            <div className="max-w-md w-full bg-[#12151B]/95 border border-[#262B36] rounded-xl p-6 text-center space-y-4 pointer-events-auto">
              <h2 className="text-lg font-semibold text-slate-100">
                Prepara tu escena de grabación
              </h2>
              <p className="text-sm text-slate-400 leading-relaxed">
                Elige una pantalla, ventana o pestaña para capturar, activa tu cámara con máscara personalizable y ajusta los canales de audio.
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={onSelectDisplaySource}
                  className="px-4 py-2 rounded-md bg-[#3B82F6] hover:bg-blue-500 text-white text-xs font-semibold flex items-center gap-2 transition-colors whitespace-nowrap"
                >
                  <Monitor className="w-4 h-4" />
                  <span>Elegir pantalla o ventana</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onChangeCameraConfig((prev) => ({ ...prev, enabled: true }))
                  }
                  className="px-4 py-2 rounded-md bg-[#181C24] border border-[#262B36] hover:border-slate-500 text-slate-200 text-xs font-medium flex items-center gap-2 transition-colors whitespace-nowrap"
                >
                  <Camera className="w-4 h-4" />
                  <span>Activar cámara</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onChangeCameraConfig((prev) => ({
                      ...prev,
                      enabled: true,
                      demoMode: true,
                    }))
                  }
                  className="px-3 py-2 rounded-md text-slate-400 hover:text-slate-200 text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Probar cámara virtual</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Countdown Overlay */}
        {status === 'countdown' && (
          <div className="absolute inset-0 bg-[#080A0D]/75 flex flex-col items-center justify-center gap-4 z-20">
            <div className="w-24 h-24 rounded-full border-2 border-[#E11D48] bg-[#12151B] flex items-center justify-center font-['Plus_Jakarta_Sans'] text-4xl font-bold tabular-nums text-white">
              {countdownValue}
            </div>
            <p className="text-sm text-slate-300">Comenzando grabación...</p>
            <button
              type="button"
              onClick={onCancelCountdown}
              className="px-3 py-1.5 rounded-md bg-[#181C24] border border-[#262B36] hover:text-white text-slate-300 text-xs font-medium flex items-center gap-1.5"
            >
              <X className="w-3.5 h-3.5" />
              <span>Cancelar</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
