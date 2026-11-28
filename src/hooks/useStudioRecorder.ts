import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  AudioConfig,
  CameraConfig,
  RecordingItem,
  RecordingStatus,
  ScreenConfig,
} from '../types/studio';
import { buildMaskPath } from '../utils/maskGeometry';
import { useAudioMixer } from './useAudioMixer';

interface UseStudioRecorderProps {
  screenConfig: ScreenConfig;
  cameraConfig: CameraConfig;
  audioConfig: AudioConfig;
  onRecordingCreated: (item: RecordingItem) => void;
  onDevicesNeedRefresh: () => void;
}

function selectSupportedMimeType(): string {
  const candidates = [
    'video/webm;codecs=vp9,opus',
    'video/webm;codecs=vp8,opus',
    'video/webm;codecs=h264,opus',
    'video/webm',
    'video/mp4;codecs=avc1,mp4a.40.2',
    'video/mp4',
  ];
  for (const mime of candidates) {
    if (typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(mime)) {
      return mime;
    }
  }
  return '';
}

function computeTargetDimensions(
  sourceW: number,
  sourceH: number,
  screenConfig: ScreenConfig
): { width: number; height: number } {
  let baseW = sourceW || 1920;
  let baseH = sourceH || 1080;

  if (screenConfig.captureMode === 'crop') {
    baseW = Math.max(120, Math.round(baseW * screenConfig.cropRect.width));
    baseH = Math.max(120, Math.round(baseH * screenConfig.cropRect.height));
  }

  let targetW = baseW;
  let targetH = baseH;

  const maxHeights: Record<ScreenConfig['resolution'], number | null> = {
    source: null,
    '1440p': 1440,
    '1080p': 1080,
    '720p': 720,
  };

  const capH = maxHeights[screenConfig.resolution];
  if (capH && baseH > capH) {
    const scale = capH / baseH;
    targetW = Math.round(baseW * scale);
    targetH = Math.round(baseH * scale);
  }

  // Ensure even dimensions for video codecs
  targetW = Math.max(64, targetW - (targetW % 2));
  targetH = Math.max(64, targetH - (targetH % 2));
  return { width: targetW, height: targetH };
}

function drawCoverVideo(
  ctx: CanvasRenderingContext2D,
  video: HTMLVideoElement | HTMLCanvasElement,
  srcW: number,
  srcH: number,
  dx: number,
  dy: number,
  dw: number,
  dh: number,
  mirror: boolean
) {
  if (srcW <= 0 || srcH <= 0 || dw <= 0 || dh <= 0) return;
  const srcAspect = srcW / srcH;
  const dstAspect = dw / dh;

  let sx = 0;
  let sy = 0;
  let sw = srcW;
  let sh = srcH;

  if (srcAspect > dstAspect) {
    sw = srcH * dstAspect;
    sx = (srcW - sw) / 2;
  } else {
    sh = srcW / dstAspect;
    sy = (srcH - sh) / 2;
  }

  ctx.save();
  if (mirror) {
    ctx.translate(dx + dw, dy);
    ctx.scale(-1, 1);
    ctx.drawImage(video, sx, sy, sw, sh, 0, 0, dw, dh);
  } else {
    ctx.drawImage(video, sx, sy, sw, sh, dx, dy, dw, dh);
  }
  ctx.restore();
}

export function useStudioRecorder({
  screenConfig,
  cameraConfig,
  audioConfig,
  onRecordingCreated,
  onDevicesNeedRefresh,
}: UseStudioRecorderProps) {
  const [displayStream, setDisplayStream] = useState<MediaStream | null>(null);
  const [cameraStream, setCameraStream] = useState<MediaStream | null>(null);
  const [micStream, setMicStream] = useState<MediaStream | null>(null);

  const [status, setStatus] = useState<RecordingStatus>('idle');
  const [countdownValue, setCountdownValue] = useState<number>(0);
  const [elapsedMs, setElapsedMs] = useState<number>(0);
  const [estimatedBytes, setEstimatedBytes] = useState<number>(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [displayInfo, setDisplayInfo] = useState<{
    width: number;
    height: number;
    hasAudio: boolean;
    label: string;
  } | null>(null);

  // Offscreen hidden video elements & compositor canvas
  const displayVideoRef = useRef<HTMLVideoElement | null>(null);
  const cameraVideoRef = useRef<HTMLVideoElement | null>(null);
  const recordCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);

  // Keep latest configs in refs so the compositor loop reads current values with zero restarts
  const screenConfigRef = useRef(screenConfig);
  const cameraConfigRef = useRef(cameraConfig);
  const statusRef = useRef(status);

  screenConfigRef.current = screenConfig;
  cameraConfigRef.current = cameraConfig;
  statusRef.current = status;

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const activeStartTsRef = useRef<number>(0);
  const accumulatedMsRef = useRef<number>(0);
  const countdownTimerRef = useRef<number | null>(null);
  const recordingStartMetaRef = useRef<{ width: number; height: number; hasAudio: boolean }>({
    width: 1920,
    height: 1080,
    hasAudio: false,
  });

  const { micLevel, systemLevel, mixedStream, hasActiveAudioTrack } = useAudioMixer(
    micStream,
    displayStream,
    audioConfig
  );

  // Lazily create hidden HTMLVideoElements and recording canvas
  useEffect(() => {
    const dVid = document.createElement('video');
    dVid.muted = true;
    dVid.playsInline = true;
    dVid.autoplay = true;
    displayVideoRef.current = dVid;

    const cVid = document.createElement('video');
    cVid.muted = true;
    cVid.playsInline = true;
    cVid.autoplay = true;
    cameraVideoRef.current = cVid;

    const rCanvas = document.createElement('canvas');
    rCanvas.width = 1920;
    rCanvas.height = 1080;
    recordCanvasRef.current = rCanvas;

    return () => {
      dVid.srcObject = null;
      cVid.srcObject = null;
    };
  }, []);

  // Connect display stream to hidden video element
  useEffect(() => {
    const vid = displayVideoRef.current;
    if (!vid) return;
    vid.srcObject = displayStream;
    if (displayStream) {
      vid.play().catch(() => {});
      const vTrack = displayStream.getVideoTracks()[0];
      const settings = vTrack?.getSettings();
      setDisplayInfo({
        width: settings?.width || 1920,
        height: settings?.height || 1080,
        hasAudio: displayStream.getAudioTracks().length > 0,
        label: vTrack?.label || 'Pantalla compartida',
      });
    } else {
      setDisplayInfo(null);
    }
  }, [displayStream]);

  // Manage camera stream lifecycle based on cameraConfig.enabled & deviceId
  useEffect(() => {
    let cancelled = false;
    let activeStream: MediaStream | null = null;

    async function syncCamera() {
      if (!cameraConfig.enabled || cameraConfig.demoMode) {
        setCameraStream((prev) => {
          prev?.getTracks().forEach((t) => t.stop());
          return null;
        });
        return;
      }

      try {
        const constraints: MediaStreamConstraints = {
          video: cameraConfig.deviceId
            ? { deviceId: { exact: cameraConfig.deviceId }, width: { ideal: 1280 }, height: { ideal: 720 } }
            : { width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: false,
        };
        const stream = await navigator.mediaDevices.getUserMedia(constraints);
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        activeStream = stream;
        setCameraStream((prev) => {
          prev?.getTracks().forEach((t) => t.stop());
          return stream;
        });
        setErrorMessage(null);
        onDevicesNeedRefresh();
      } catch (err) {
        if (!cancelled) {
          const msg =
            err instanceof Error
              ? err.message
              : 'No se pudo acceder a la cámara seleccionada.';
          setErrorMessage(`Cámara: ${msg}`);
        }
      }
    }

    syncCamera();

    return () => {
      cancelled = true;
      if (activeStream) {
        activeStream.getTracks().forEach((t) => t.stop());
      }
    };
  }, [cameraConfig.enabled, cameraConfig.demoMode, cameraConfig.deviceId, onDevicesNeedRefresh]);

  // Bind cameraStream to hidden video element
  useEffect(() => {
    const vid = cameraVideoRef.current;
    if (!vid) return;
    vid.srcObject = cameraStream;
    if (cameraStream) {
      vid.play().catch(() => {});
    }
  }, [cameraStream]);

  // Manage microphone stream lifecycle
  useEffect(() => {
    let cancelled = false;
    let activeStream: MediaStream | null = null;

    async function syncMic() {
      if (!audioConfig.micEnabled) {
        setMicStream((prev) => {
          prev?.getTracks().forEach((t) => t.stop());
          return null;
        });
        return;
      }

      try {
        const constraints: MediaStreamConstraints = {
          audio: audioConfig.micDeviceId
            ? {
                deviceId: { exact: audioConfig.micDeviceId },
                echoCancellation: true,
                noiseSuppression: true,
                autoGainControl: true,
              }
            : {
                echoCancellation: true,
                noiseSuppression: true,
                autoGainControl: true,
              },
          video: false,
        };
        const stream = await navigator.mediaDevices.getUserMedia(constraints);
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        activeStream = stream;
        setMicStream((prev) => {
          prev?.getTracks().forEach((t) => t.stop());
          return stream;
        });
        onDevicesNeedRefresh();
      } catch (err) {
        if (!cancelled) {
          const msg =
            err instanceof Error
              ? err.message
              : 'No se pudo acceder al micrófono.';
          setErrorMessage(`Micrófono: ${msg}`);
        }
      }
    }

    syncMic();

    return () => {
      cancelled = true;
      if (activeStream) {
        activeStream.getTracks().forEach((t) => t.stop());
      }
    };
  }, [audioConfig.micEnabled, audioConfig.micDeviceId, onDevicesNeedRefresh]);

  const stopDisplayShare = useCallback(() => {
    setDisplayStream((prev) => {
      prev?.getTracks().forEach((t) => t.stop());
      return null;
    });
  }, []);

  const selectDisplaySource = useCallback(async () => {
    setErrorMessage(null);
    if (!navigator.mediaDevices?.getDisplayMedia) {
      setErrorMessage('Este navegador no soporta captura de pantalla (getDisplayMedia).');
      return null;
    }
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: {
          frameRate: { ideal: screenConfigRef.current.fps, max: 60 },
        },
        audio: true,
      });

      const vTrack = stream.getVideoTracks()[0];
      if (vTrack) {
        vTrack.onended = () => {
          setDisplayStream(null);
          if (statusRef.current === 'recording' || statusRef.current === 'paused') {
            // Stop recording cleanly if user stops sharing via browser native bar
            mediaRecorderRef.current?.stop();
          }
        };
      }

      setDisplayStream((prev) => {
        prev?.getTracks().forEach((t) => t.stop());
        return stream;
      });
      return stream;
    } catch (err) {
      if (err instanceof DOMException && err.name === 'NotAllowedError') {
        // User cancelled native picker
        return null;
      }
      setErrorMessage(
        err instanceof Error ? err.message : 'Error al seleccionar fuente de pantalla.'
      );
      return null;
    }
  }, []);

  // Draw synthetic demo camera portrait when demoMode is enabled
  const drawDemoCameraFrame = useCallback(
    (ctx: CanvasRenderingContext2D, dx: number, dy: number, dw: number, dh: number, t: number) => {
      const grad = ctx.createLinearGradient(dx, dy, dx + dw, dy + dh);
      grad.addColorStop(0, '#1E293B');
      grad.addColorStop(0.5, '#0F172A');
      grad.addColorStop(1, '#1D4ED8');
      ctx.fillStyle = grad;
      ctx.fillRect(dx, dy, dw, dh);

      // Subtle animated studio halo
      const pulse = 0.5 + 0.5 * Math.sin(t * 0.002);
      const radGrad = ctx.createRadialGradient(
        dx + dw * 0.5,
        dy + dh * 0.4,
        dw * 0.05,
        dx + dw * 0.5,
        dy + dh * 0.45,
        dw * (0.45 + pulse * 0.05)
      );
      radGrad.addColorStop(0, 'rgba(96, 165, 250, 0.35)');
      radGrad.addColorStop(1, 'rgba(15, 23, 42, 0)');
      ctx.fillStyle = radGrad;
      ctx.fillRect(dx, dy, dw, dh);

      // Clean geometric silhouette
      ctx.fillStyle = 'rgba(226, 232, 240, 0.85)';
      ctx.beginPath();
      ctx.arc(dx + dw * 0.5, dy + dh * 0.38, Math.min(dw, dh) * 0.16, 0, Math.PI * 2);
      ctx.fill();

      ctx.beginPath();
      ctx.ellipse(
        dx + dw * 0.5,
        dy + dh * 0.85,
        Math.min(dw, dh) * 0.34,
        Math.min(dw, dh) * 0.28,
        0,
        Math.PI,
        Math.PI * 2
      );
      ctx.fill();
    },
    []
  );

  // Compositor loop driven by Web Worker so background tab recording never throttles
  useEffect(() => {
    const workerCode = `
      let timer = null;
      self.onmessage = function(e) {
        if (e.data && e.data.type === 'start') {
          if (timer) clearInterval(timer);
          timer = setInterval(function() { self.postMessage('tick'); }, e.data.interval);
        } else if (e.data && e.data.type === 'stop') {
          if (timer) { clearInterval(timer); timer = null; }
        }
      };
    `;
    const blob = new Blob([workerCode], { type: 'application/javascript' });
    const workerUrl = URL.createObjectURL(blob);
    const worker = new Worker(workerUrl);

    const drawCameraOverlay = (
      ctx: CanvasRenderingContext2D,
      regionX: number,
      regionY: number,
      regionW: number,
      regionH: number,
      camCfg: CameraConfig,
      now: number
    ) => {
      if (!camCfg.enabled) return;
      const camVid = cameraVideoRef.current;
      const hasCamVideo = Boolean(camVid && camVid.readyState >= 2 && camVid.videoWidth > 0);
      if (!hasCamVideo && !camCfg.demoMode) return;

      const camW = camCfg.width * regionW;
      const camH = camCfg.height * regionH;
      const camX = regionX + camCfg.x * regionW;
      const camY = regionY + camCfg.y * regionH;

      ctx.save();
      ctx.globalAlpha = Math.max(0.1, Math.min(1, camCfg.opacity));

      // Clip mask path
      ctx.save();
      buildMaskPath(ctx, { x: camX, y: camY, width: camW, height: camH }, camCfg);
      ctx.clip();

      if (hasCamVideo && camVid) {
        drawCoverVideo(
          ctx,
          camVid,
          camVid.videoWidth,
          camVid.videoHeight,
          camX,
          camY,
          camW,
          camH,
          camCfg.mirror
        );
      } else {
        drawDemoCameraFrame(ctx, camX, camY, camW, camH, now);
      }
      ctx.restore();

      // Optional crisp border along exact mask path
      if (camCfg.borderWidth > 0) {
        buildMaskPath(ctx, { x: camX, y: camY, width: camW, height: camH }, camCfg);
        ctx.lineWidth = camCfg.borderWidth * (regionW / 1280);
        ctx.strokeStyle = camCfg.borderColor;
        ctx.stroke();
      }

      ctx.restore();
    };

    const renderFrame = () => {
      const rCanvas = recordCanvasRef.current;
      if (!rCanvas) return;
      const rCtx = rCanvas.getContext('2d');
      if (!rCtx) return;

      const sCfg = screenConfigRef.current;
      const cCfg = cameraConfigRef.current;
      const dVid = displayVideoRef.current;
      const now = performance.now();

      const hasDisplay = Boolean(dVid && dVid.readyState >= 2 && dVid.videoWidth > 0);
      const srcW = hasDisplay && dVid ? dVid.videoWidth : 1920;
      const srcH = hasDisplay && dVid ? dVid.videoHeight : 1080;

      // 1. Update Recording Canvas (always outputs exact target composition)
      const target = computeTargetDimensions(srcW, srcH, sCfg);
      if (rCanvas.width !== target.width || rCanvas.height !== target.height) {
        rCanvas.width = target.width;
        rCanvas.height = target.height;
      }

      rCtx.clearRect(0, 0, rCanvas.width, rCanvas.height);

      if (hasDisplay && dVid) {
        if (sCfg.captureMode === 'crop') {
          const sx = Math.round(sCfg.cropRect.x * srcW);
          const sy = Math.round(sCfg.cropRect.y * srcH);
          const sw = Math.max(16, Math.round(sCfg.cropRect.width * srcW));
          const sh = Math.max(16, Math.round(sCfg.cropRect.height * srcH));
          rCtx.drawImage(dVid, sx, sy, sw, sh, 0, 0, rCanvas.width, rCanvas.height);
        } else {
          rCtx.drawImage(dVid, 0, 0, srcW, srcH, 0, 0, rCanvas.width, rCanvas.height);
        }
      } else {
        // Clean dark studio canvas background when only camera/demo is active
        rCtx.fillStyle = '#0F131A';
        rCtx.fillRect(0, 0, rCanvas.width, rCanvas.height);
        rCtx.strokeStyle = 'rgba(255, 255, 255, 0.04)';
        rCtx.lineWidth = 1;
        const step = 64;
        for (let gx = step; gx < rCanvas.width; gx += step) {
          rCtx.beginPath();
          rCtx.moveTo(gx, 0);
          rCtx.lineTo(gx, rCanvas.height);
          rCtx.stroke();
        }
        for (let gy = step; gy < rCanvas.height; gy += step) {
          rCtx.beginPath();
          rCtx.moveTo(0, gy);
          rCtx.lineTo(rCanvas.width, gy);
          rCtx.stroke();
        }
      }

      drawCameraOverlay(rCtx, 0, 0, rCanvas.width, rCanvas.height, cCfg, now);

      // 2. Update Stage Preview Canvas
      const pCanvas = previewCanvasRef.current;
      if (pCanvas) {
        const pCtx = pCanvas.getContext('2d');
        if (pCtx) {
          const showFullSourceForCropEdit =
            sCfg.captureMode === 'crop' &&
            !sCfg.previewCroppedOnly &&
            statusRef.current === 'idle';

          if (showFullSourceForCropEdit) {
            const pW = srcW;
            const pH = srcH;
            if (pCanvas.width !== pW || pCanvas.height !== pH) {
              pCanvas.width = pW;
              pCanvas.height = pH;
            }
            pCtx.clearRect(0, 0, pW, pH);
            if (hasDisplay && dVid) {
              pCtx.drawImage(dVid, 0, 0, pW, pH);
            } else {
              pCtx.fillStyle = '#0F131A';
              pCtx.fillRect(0, 0, pW, pH);
              pCtx.strokeStyle = 'rgba(255, 255, 255, 0.04)';
              pCtx.lineWidth = 1;
              for (let gx = 64; gx < pW; gx += 64) {
                pCtx.beginPath();
                pCtx.moveTo(gx, 0);
                pCtx.lineTo(gx, pH);
                pCtx.stroke();
              }
              for (let gy = 64; gy < pH; gy += 64) {
                pCtx.beginPath();
                pCtx.moveTo(0, gy);
                pCtx.lineTo(pW, gy);
                pCtx.stroke();
              }
            }

            // Dim outside crop rectangle
            const cx = sCfg.cropRect.x * pW;
            const cy = sCfg.cropRect.y * pH;
            const cw = sCfg.cropRect.width * pW;
            const ch = sCfg.cropRect.height * pH;

            pCtx.save();
            pCtx.fillStyle = 'rgba(8, 10, 14, 0.62)';
            pCtx.beginPath();
            pCtx.rect(0, 0, pW, pH);
            pCtx.rect(cx, cy, cw, ch);
            pCtx.fill('evenodd');
            pCtx.restore();

            // Draw camera inside the cropped region so position is WYSIWYG
            drawCameraOverlay(pCtx, cx, cy, cw, ch, cCfg, now);
          } else {
            if (pCanvas.width !== rCanvas.width || pCanvas.height !== rCanvas.height) {
              pCanvas.width = rCanvas.width;
              pCanvas.height = rCanvas.height;
            }
            pCtx.clearRect(0, 0, pCanvas.width, pCanvas.height);
            pCtx.drawImage(rCanvas, 0, 0);
          }
        }
      }
    };

    worker.onmessage = () => {
      renderFrame();
    };

    const intervalMs = Math.max(16, Math.round(1000 / screenConfig.fps));
    worker.postMessage({ type: 'start', interval: intervalMs });

    return () => {
      worker.postMessage({ type: 'stop' });
      worker.terminate();
      URL.revokeObjectURL(workerUrl);
    };
  }, [screenConfig.fps, drawDemoCameraFrame]);

  // Live timer ticker during recording
  useEffect(() => {
    if (status !== 'recording') return;
    const id = window.setInterval(() => {
      const now = Date.now();
      setElapsedMs(accumulatedMsRef.current + (now - activeStartTsRef.current));
    }, 100);
    return () => clearInterval(id);
  }, [status]);

  const beginMediaRecorder = useCallback(
    (activeDisplay: MediaStream | null) => {
      const rCanvas = recordCanvasRef.current;
      if (!rCanvas) return;

      const fps = screenConfigRef.current.fps;
      const canvasStream = rCanvas.captureStream(fps);
      const tracks: MediaStreamTrack[] = [...canvasStream.getVideoTracks()];

      const audioTracks = mixedStream?.getAudioTracks() ?? [];
      if (audioTracks.length > 0 && hasActiveAudioTrack) {
        tracks.push(...audioTracks);
      } else if (activeDisplay && activeDisplay.getAudioTracks().length > 0 && audioConfig.systemAudioEnabled && !audioConfig.systemMuted) {
        tracks.push(...activeDisplay.getAudioTracks());
      }

      const combinedStream = new MediaStream(tracks);
      const mimeType = selectSupportedMimeType();
      const videoBitsPerSecond = screenConfigRef.current.bitrateMbps * 1_000_000;

      const options: MediaRecorderOptions = {
        videoBitsPerSecond,
        audioBitsPerSecond: 192_000,
      };
      if (mimeType) {
        options.mimeType = mimeType;
      }

      const recorder = new MediaRecorder(combinedStream, options);
      chunksRef.current = [];
      setEstimatedBytes(0);
      accumulatedMsRef.current = 0;
      activeStartTsRef.current = Date.now();
      setElapsedMs(0);

      recordingStartMetaRef.current = {
        width: rCanvas.width,
        height: rCanvas.height,
        hasAudio: tracks.some((t) => t.kind === 'audio'),
      };

      recorder.ondataavailable = (ev: BlobEvent) => {
        if (ev.data && ev.data.size > 0) {
          chunksRef.current.push(ev.data);
          setEstimatedBytes((prev) => prev + ev.data.size);
        }
      };

      recorder.onstop = () => {
        const finalDuration =
          statusRef.current === 'recording'
            ? accumulatedMsRef.current + (Date.now() - activeStartTsRef.current)
            : accumulatedMsRef.current;

        const outMime = recorder.mimeType || mimeType || 'video/webm';
        const blob = new Blob(chunksRef.current, { type: outMime });
        const url = URL.createObjectURL(blob);
        const now = new Date();
        const stamp = `${now.getHours().toString().padStart(2, '0')}-${now
          .getMinutes()
          .toString()
          .padStart(2, '0')}-${now.getSeconds().toString().padStart(2, '0')}`;

        onRecordingCreated({
          id: crypto.randomUUID(),
          name: `Grabación ${stamp}`,
          blob,
          url,
          mimeType: outMime,
          durationMs: finalDuration,
          sizeBytes: blob.size,
          width: recordingStartMetaRef.current.width,
          height: recordingStartMetaRef.current.height,
          createdAt: Date.now(),
          hasAudio: recordingStartMetaRef.current.hasAudio,
        });

        canvasStream.getTracks().forEach((t) => t.stop());
        setStatus('idle');
        setElapsedMs(0);
        setEstimatedBytes(0);
        mediaRecorderRef.current = null;
      };

      mediaRecorderRef.current = recorder;
      recorder.start(500);
      setStatus('recording');
    },
    [audioConfig.systemAudioEnabled, audioConfig.systemMuted, hasActiveAudioTrack, mixedStream, onRecordingCreated]
  );

  const startRecording = useCallback(async () => {
    setErrorMessage(null);
    let activeDisplay = displayStream;

    // If user hasn't picked a screen yet and camera isn't enabled, prompt screen picker automatically
    if (!activeDisplay && !cameraConfigRef.current.enabled) {
      activeDisplay = await selectDisplaySource();
      if (!activeDisplay) return;
    }

    const countdown = screenConfigRef.current.countdownSeconds;
    if (countdown > 0) {
      setStatus('countdown');
      setCountdownValue(countdown);
      let remaining = countdown;
      countdownTimerRef.current = window.setInterval(() => {
        remaining -= 1;
        if (remaining <= 0) {
          if (countdownTimerRef.current) {
            clearInterval(countdownTimerRef.current);
            countdownTimerRef.current = null;
          }
          setCountdownValue(0);
          beginMediaRecorder(activeDisplay);
        } else {
          setCountdownValue(remaining);
        }
      }, 1000);
    } else {
      beginMediaRecorder(activeDisplay);
    }
  }, [beginMediaRecorder, displayStream, selectDisplaySource]);

  const cancelCountdown = useCallback(() => {
    if (countdownTimerRef.current) {
      clearInterval(countdownTimerRef.current);
      countdownTimerRef.current = null;
    }
    setCountdownValue(0);
    setStatus('idle');
  }, []);

  const pauseRecording = useCallback(() => {
    const rec = mediaRecorderRef.current;
    if (!rec || rec.state !== 'recording') return;
    rec.pause();
    accumulatedMsRef.current += Date.now() - activeStartTsRef.current;
    setElapsedMs(accumulatedMsRef.current);
    setStatus('paused');
  }, []);

  const resumeRecording = useCallback(() => {
    const rec = mediaRecorderRef.current;
    if (!rec || rec.state !== 'paused') return;
    activeStartTsRef.current = Date.now();
    rec.resume();
    setStatus('recording');
  }, []);

  const stopRecording = useCallback(() => {
    if (statusRef.current === 'countdown') {
      cancelCountdown();
      return;
    }
    const rec = mediaRecorderRef.current;
    if (!rec || rec.state === 'inactive') return;
    rec.stop();
  }, [cancelCountdown]);

  return {
    previewCanvasRef,
    displayStream,
    displayInfo,
    cameraStream,
    micStream,
    status,
    countdownValue,
    elapsedMs,
    estimatedBytes,
    micLevel,
    systemLevel,
    errorMessage,
    clearError: () => setErrorMessage(null),
    selectDisplaySource,
    stopDisplayShare,
    startRecording,
    pauseRecording,
    resumeRecording,
    stopRecording,
    cancelCountdown,
  };
}
