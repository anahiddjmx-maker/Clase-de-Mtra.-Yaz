/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { AlertCircle, X } from 'lucide-react';
import { useCallback, useState } from 'react';
import { CanvasStage } from './components/CanvasStage';
import { InspectorSidebar } from './components/InspectorSidebar';
import { RecordingsView } from './components/RecordingsView';
import { TopBar } from './components/TopBar';
import { TransportBar } from './components/TransportBar';
import { useMediaDevices } from './hooks/useMediaDevices';
import { useStudioRecorder } from './hooks/useStudioRecorder';
import type {
  AudioConfig,
  CameraConfig,
  RecordingItem,
  ScreenConfig,
} from './types/studio';
import { CUSTOM_POLYGON_PRESETS } from './utils/maskGeometry';

const INITIAL_SCREEN_CONFIG: ScreenConfig = {
  captureMode: 'display',
  cropRect: { x: 0.1, y: 0.1, width: 0.8, height: 0.8 },
  cropAspectRatio: 'free',
  previewCroppedOnly: false,
  resolution: 'source',
  fps: 30,
  bitrateMbps: 8,
  countdownSeconds: 3,
};

const INITIAL_CAMERA_CONFIG: CameraConfig = {
  enabled: false,
  demoMode: false,
  deviceId: '',
  mirror: true,
  x: 0.75,
  y: 0.56,
  width: 0.22,
  height: 0.39,
  lockAspect: true,
  opacity: 1,
  maskShape: 'circle',
  cornerRadius: 16,
  polygonSides: 6,
  polygonRotation: 0,
  starInset: 0.45,
  customPoints: CUSTOM_POLYGON_PRESETS[0].points,
  borderWidth: 2,
  borderColor: '#FFFFFF',
};

const INITIAL_AUDIO_CONFIG: AudioConfig = {
  micEnabled: false,
  micDeviceId: '',
  micGain: 1,
  micMuted: false,
  systemAudioEnabled: true,
  systemGain: 1,
  systemMuted: false,
  outputDeviceId: '',
};

export default function App() {
  const [activeView, setActiveView] = useState<'studio' | 'recordings'>('studio');
  const [screenConfig, setScreenConfig] = useState<ScreenConfig>(INITIAL_SCREEN_CONFIG);
  const [cameraConfig, setCameraConfig] = useState<CameraConfig>(INITIAL_CAMERA_CONFIG);
  const [audioConfig, setAudioConfig] = useState<AudioConfig>(INITIAL_AUDIO_CONFIG);

  const [recordings, setRecordings] = useState<RecordingItem[]>([]);
  const [selectedRecordingId, setSelectedRecordingId] = useState<string | null>(null);

  const { devices, isRefreshing, refreshDevices } = useMediaDevices();

  const handleRecordingCreated = useCallback((item: RecordingItem) => {
    setRecordings((prev) => [item, ...prev]);
    setSelectedRecordingId(item.id);
    setActiveView('recordings');
  }, []);

  const {
    previewCanvasRef,
    displayStream,
    displayInfo,
    status,
    countdownValue,
    elapsedMs,
    estimatedBytes,
    micLevel,
    systemLevel,
    errorMessage,
    clearError,
    selectDisplaySource,
    startRecording,
    pauseRecording,
    resumeRecording,
    stopRecording,
    cancelCountdown,
  } = useStudioRecorder({
    screenConfig,
    cameraConfig,
    audioConfig,
    onRecordingCreated: handleRecordingCreated,
    onDevicesNeedRefresh: refreshDevices,
  });

  const handleRenameRecording = useCallback((id: string, name: string) => {
    setRecordings((prev) =>
      prev.map((r) => (r.id === id ? { ...r, name } : r))
    );
  }, []);

  const handleDeleteRecording = useCallback((id: string) => {
    setRecordings((prev) => {
      const target = prev.find((r) => r.id === id);
      if (target) {
        URL.revokeObjectURL(target.url);
      }
      const next = prev.filter((r) => r.id !== id);
      setSelectedRecordingId((curr) =>
        curr === id ? (next[0]?.id ?? null) : curr
      );
      return next;
    });
  }, []);

  return (
    <div className="h-screen w-screen flex flex-col overflow-hidden bg-[#0C0E12] text-[#F1F5F9]">
      <TopBar
        activeView={activeView}
        onChangeView={setActiveView}
        recordingsCount={recordings.length}
        status={status}
        elapsedMs={elapsedMs}
        onStartRecording={startRecording}
        onPauseRecording={pauseRecording}
        onResumeRecording={resumeRecording}
        onStopRecording={stopRecording}
      />

      {errorMessage && (
        <div
          role="alert"
          className="px-6 py-2 bg-rose-950/70 border-b border-rose-500/40 text-xs text-rose-200 flex items-center justify-between gap-4 shrink-0"
        >
          <div className="flex items-center gap-2 min-w-0">
            <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
            <span className="truncate">{errorMessage}</span>
          </div>
          <button
            type="button"
            onClick={clearError}
            aria-label="Cerrar aviso"
            className="text-rose-300 hover:text-white shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {activeView === 'studio' ? (
        <div className="flex-1 flex flex-col lg:flex-row min-h-0">
          <div className="flex-1 flex flex-col min-w-0 min-h-0">
            <CanvasStage
              previewCanvasRef={previewCanvasRef}
              screenConfig={screenConfig}
              onChangeScreenConfig={setScreenConfig}
              cameraConfig={cameraConfig}
              onChangeCameraConfig={setCameraConfig}
              hasDisplayStream={Boolean(displayStream)}
              displayInfo={displayInfo}
              status={status}
              countdownValue={countdownValue}
              onSelectDisplaySource={selectDisplaySource}
              onCancelCountdown={cancelCountdown}
            />

            <TransportBar
              status={status}
              elapsedMs={elapsedMs}
              estimatedBytes={estimatedBytes}
              micLevel={micLevel}
              systemLevel={systemLevel}
              cameraConfig={cameraConfig}
              onToggleCamera={() =>
                setCameraConfig((prev) => ({ ...prev, enabled: !prev.enabled }))
              }
              audioConfig={audioConfig}
              onToggleMicMute={() =>
                setAudioConfig((prev) =>
                  prev.micEnabled
                    ? { ...prev, micMuted: !prev.micMuted }
                    : { ...prev, micEnabled: true, micMuted: false }
                )
              }
              onToggleSystemMute={() =>
                setAudioConfig((prev) =>
                  prev.systemAudioEnabled
                    ? { ...prev, systemMuted: !prev.systemMuted }
                    : { ...prev, systemAudioEnabled: true, systemMuted: false }
                )
              }
              screenConfig={screenConfig}
              onToggleCropMode={() =>
                setScreenConfig((prev) => ({
                  ...prev,
                  captureMode: prev.captureMode === 'crop' ? 'display' : 'crop',
                  previewCroppedOnly: false,
                }))
              }
              onStartRecording={startRecording}
              onPauseRecording={pauseRecording}
              onResumeRecording={resumeRecording}
              onStopRecording={stopRecording}
            />
          </div>

          <InspectorSidebar
            devices={devices}
            isRefreshingDevices={isRefreshing}
            onRefreshDevices={refreshDevices}
            screenConfig={screenConfig}
            onChangeScreenConfig={setScreenConfig}
            cameraConfig={cameraConfig}
            onChangeCameraConfig={setCameraConfig}
            audioConfig={audioConfig}
            onChangeAudioConfig={setAudioConfig}
            micLevel={micLevel}
            systemLevel={systemLevel}
            hasDisplayAudio={Boolean(displayInfo?.hasAudio)}
            status={status}
            onSelectDisplaySource={selectDisplaySource}
          />
        </div>
      ) : (
        <RecordingsView
          recordings={recordings}
          selectedId={selectedRecordingId}
          onSelect={setSelectedRecordingId}
          onRename={handleRenameRecording}
          onDelete={handleDeleteRecording}
          onBackToStudio={() => setActiveView('studio')}
        />
      )}
    </div>
  );
}
