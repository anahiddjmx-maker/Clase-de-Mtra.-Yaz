export type MaskShape =
  | 'circle'
  | 'rounded-square'
  | 'hexagon'
  | 'octagon'
  | 'diamond'
  | 'triangle'
  | 'star'
  | 'polygon'
  | 'custom';

export interface PolygonPoint {
  x: number; // normalized 0..1 inside camera box
  y: number; // normalized 0..1 inside camera box
}

export interface CameraConfig {
  enabled: boolean;
  demoMode: boolean;
  deviceId: string;
  mirror: boolean;
  x: number; // normalized 0..1 of output canvas width (left edge)
  y: number; // normalized 0..1 of output canvas height (top edge)
  width: number; // normalized 0..1 of output canvas width
  height: number; // normalized 0..1 of output canvas height
  lockAspect: boolean;
  opacity: number; // 0.1 .. 1.0
  maskShape: MaskShape;
  cornerRadius: number; // 0 .. 50 (percentage for rounded-square & polygon smoothing)
  polygonSides: number; // 3 .. 12
  polygonRotation: number; // 0 .. 360 degrees
  starInset: number; // 0.25 .. 0.75 for star inner radius ratio
  customPoints: PolygonPoint[];
  borderWidth: number; // 0 .. 8 px
  borderColor: string;
}

export interface AudioConfig {
  micEnabled: boolean;
  micDeviceId: string;
  micGain: number; // 0 .. 1.5
  micMuted: boolean;
  systemAudioEnabled: boolean;
  systemGain: number; // 0 .. 1.5
  systemMuted: boolean;
  outputDeviceId: string;
}

export type CropAspectRatio = 'free' | '16:9' | '9:16' | '4:3' | '1:1';

export interface CropRect {
  x: number; // normalized 0..1 of display video
  y: number; // normalized 0..1 of display video
  width: number; // normalized 0..1
  height: number; // normalized 0..1
}

export interface ScreenConfig {
  captureMode: 'display' | 'crop';
  cropRect: CropRect;
  cropAspectRatio: CropAspectRatio;
  previewCroppedOnly: boolean;
  resolution: 'source' | '1080p' | '1440p' | '720p';
  fps: 30 | 60;
  bitrateMbps: 4 | 8 | 16;
  countdownSeconds: 0 | 3 | 5;
}

export type RecordingStatus = 'idle' | 'countdown' | 'recording' | 'paused';

export interface RecordingItem {
  id: string;
  name: string;
  blob: Blob;
  url: string;
  mimeType: string;
  durationMs: number;
  sizeBytes: number;
  width: number;
  height: number;
  createdAt: number;
  hasAudio: boolean;
}

export type ExportFormat = 'mp4' | 'webm' | 'mov' | 'mkv' | 'gif' | 'mp3';
export type ExportQuality = 'high' | 'balanced' | 'compact';
export type ExportScale = 'original' | '1080p' | '720p' | '480p';

export interface DeviceLists {
  cameras: MediaDeviceInfo[];
  microphones: MediaDeviceInfo[];
  speakers: MediaDeviceInfo[];
}
