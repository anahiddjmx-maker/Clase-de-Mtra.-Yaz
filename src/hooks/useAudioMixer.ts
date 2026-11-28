import { useEffect, useRef, useState } from 'react';
import type { AudioConfig } from '../types/studio';

interface AudioMeterLevels {
  micLevel: number;
  systemLevel: number;
  mixedStream: MediaStream | null;
  hasActiveAudioTrack: boolean;
}

export function useAudioMixer(
  micStream: MediaStream | null,
  displayStream: MediaStream | null,
  audioConfig: AudioConfig
): AudioMeterLevels {
  const [micLevel, setMicLevel] = useState(0);
  const [systemLevel, setSystemLevel] = useState(0);
  const [mixedStream, setMixedStream] = useState<MediaStream | null>(null);
  const [hasActiveAudioTrack, setHasActiveAudioTrack] = useState(false);

  const ctxRef = useRef<AudioContext | null>(null);
  const destRef = useRef<MediaStreamAudioDestinationNode | null>(null);
  const micGainRef = useRef<GainNode | null>(null);
  const sysGainRef = useRef<GainNode | null>(null);
  const micAnalyserRef = useRef<AnalyserNode | null>(null);
  const sysAnalyserRef = useRef<AnalyserNode | null>(null);
  const micSourceRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const sysSourceRef = useRef<MediaStreamAudioSourceNode | null>(null);

  const displayAudioTrackId = displayStream?.getAudioTracks()[0]?.id ?? null;
  const micAudioTrackId = micStream?.getAudioTracks()[0]?.id ?? null;

  // Initialize / update Web Audio graph when streams change
  useEffect(() => {
    const hasMic = Boolean(micStream && micStream.getAudioTracks().length > 0);
    const hasSys = Boolean(displayStream && displayStream.getAudioTracks().length > 0);

    if (!hasMic && !hasSys) {
      setHasActiveAudioTrack(false);
      setMixedStream(null);
      setMicLevel(0);
      setSystemLevel(0);
      return;
    }

    if (!ctxRef.current || ctxRef.current.state === 'closed') {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      ctxRef.current = new AudioCtx();
      destRef.current = ctxRef.current.createMediaStreamDestination();
    }

    const ctx = ctxRef.current;
    const dest = destRef.current!;

    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }

    // Disconnect previous sources cleanly
    try {
      micSourceRef.current?.disconnect();
      micGainRef.current?.disconnect();
      micAnalyserRef.current?.disconnect();
    } catch {
      // ignore
    }
    try {
      sysSourceRef.current?.disconnect();
      sysGainRef.current?.disconnect();
      sysAnalyserRef.current?.disconnect();
    } catch {
      // ignore
    }

    micSourceRef.current = null;
    micGainRef.current = null;
    micAnalyserRef.current = null;
    sysSourceRef.current = null;
    sysGainRef.current = null;
    sysAnalyserRef.current = null;

    if (hasMic && micStream) {
      const src = ctx.createMediaStreamSource(new MediaStream(micStream.getAudioTracks()));
      const gain = ctx.createGain();
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      gain.gain.value =
        audioConfig.micEnabled && !audioConfig.micMuted ? audioConfig.micGain : 0;

      src.connect(gain);
      gain.connect(analyser);
      analyser.connect(dest);

      micSourceRef.current = src;
      micGainRef.current = gain;
      micAnalyserRef.current = analyser;
    }

    if (hasSys && displayStream) {
      const src = ctx.createMediaStreamSource(
        new MediaStream(displayStream.getAudioTracks())
      );
      const gain = ctx.createGain();
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      gain.gain.value =
        audioConfig.systemAudioEnabled && !audioConfig.systemMuted
          ? audioConfig.systemGain
          : 0;

      src.connect(gain);
      gain.connect(analyser);
      analyser.connect(dest);

      sysSourceRef.current = src;
      sysGainRef.current = gain;
      sysAnalyserRef.current = analyser;
    }

    setMixedStream(dest.stream);
    setHasActiveAudioTrack(hasMic || hasSys);
  }, [micStream, displayStream, micAudioTrackId, displayAudioTrackId]);

  // Update gains dynamically without tearing down the audio graph
  useEffect(() => {
    const ctx = ctxRef.current;
    if (!ctx) return;
    if (micGainRef.current) {
      const targetMic =
        audioConfig.micEnabled && !audioConfig.micMuted ? audioConfig.micGain : 0;
      micGainRef.current.gain.setTargetAtTime(targetMic, ctx.currentTime, 0.02);
    }
    if (sysGainRef.current) {
      const targetSys =
        audioConfig.systemAudioEnabled && !audioConfig.systemMuted
          ? audioConfig.systemGain
          : 0;
      sysGainRef.current.gain.setTargetAtTime(targetSys, ctx.currentTime, 0.02);
    }
  }, [
    audioConfig.micEnabled,
    audioConfig.micMuted,
    audioConfig.micGain,
    audioConfig.systemAudioEnabled,
    audioConfig.systemMuted,
    audioConfig.systemGain,
  ]);

  // Real-time VU metering loop
  useEffect(() => {
    let rafId = 0;
    const buffer = new Uint8Array(128);

    const computeRms = (analyser: AnalyserNode | null): number => {
      if (!analyser) return 0;
      analyser.getByteTimeDomainData(buffer);
      let sum = 0;
      for (let i = 0; i < buffer.length; i++) {
        const norm = (buffer[i] - 128) / 128;
        sum += norm * norm;
      }
      const rms = Math.sqrt(sum / buffer.length);
      return Math.min(1, rms * 3.2);
    };

    const tick = () => {
      setMicLevel(computeRms(micAnalyserRef.current));
      setSystemLevel(computeRms(sysAnalyserRef.current));
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);

    return () => cancelAnimationFrame(rafId);
  }, []);

  // Cleanup AudioContext on unmount
  useEffect(() => {
    return () => {
      if (ctxRef.current && ctxRef.current.state !== 'closed') {
        ctxRef.current.close().catch(() => {});
      }
    };
  }, []);

  return {
    micLevel,
    systemLevel,
    mixedStream,
    hasActiveAudioTrack,
  };
}
