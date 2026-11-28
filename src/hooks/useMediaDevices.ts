import { useCallback, useEffect, useState } from 'react';
import type { DeviceLists } from '../types/studio';

export function useMediaDevices() {
  const [devices, setDevices] = useState<DeviceLists>({
    cameras: [],
    microphones: [],
    speakers: [],
  });
  const [isRefreshing, setIsRefreshing] = useState(false);

  const refreshDevices = useCallback(async () => {
    if (!navigator.mediaDevices?.enumerateDevices) return;
    setIsRefreshing(true);
    try {
      const list = await navigator.mediaDevices.enumerateDevices();
      setDevices({
        cameras: list.filter((d) => d.kind === 'videoinput'),
        microphones: list.filter((d) => d.kind === 'audioinput'),
        speakers: list.filter((d) => d.kind === 'audiooutput'),
      });
    } catch {
      // Ignore enumeration failure when blocked by environment
    } finally {
      setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    refreshDevices();
    const mediaDevices = navigator.mediaDevices;
    if (!mediaDevices) return;
    const handler = () => {
      refreshDevices();
    };
    mediaDevices.addEventListener('devicechange', handler);
    return () => {
      mediaDevices.removeEventListener('devicechange', handler);
    };
  }, [refreshDevices]);

  return {
    devices,
    isRefreshing,
    refreshDevices,
  };
}
