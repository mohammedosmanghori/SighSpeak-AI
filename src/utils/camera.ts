function withTimeout<T>(promise: Promise<T>, ms: number, message: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = window.setTimeout(() => reject(new Error(message)), ms);
    promise.then(
      (val) => {
        window.clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        window.clearTimeout(timer);
        reject(err);
      }
    );
  });
}

export async function acquireWebcamStream(selectedDeviceId?: string): Promise<MediaStream> {
  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
    throw new Error(
      'Webcam API (navigator.mediaDevices.getUserMedia) is unavailable in this browser or context. Check HTTPS and site permissions.'
    );
  }

  const attempts: MediaStreamConstraints[] = [];

  if (selectedDeviceId) {
    attempts.push({
      video: { deviceId: { exact: selectedDeviceId }, width: { ideal: 1280 }, height: { ideal: 720 } },
      audio: false,
    });
  }

  attempts.push({
    video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } },
    audio: false,
  });

  attempts.push({
    video: true,
    audio: false,
  });

  let lastErr: unknown = null;
  for (const constraints of attempts) {
    try {
      return await withTimeout(
        navigator.mediaDevices.getUserMedia(constraints),
        10000,
        'Camera request timed out. Check your browser permission bar at the top of the window and click Retry.'
      );
    } catch (err) {
      lastErr = err;
      const name = (err as DOMException)?.name;
      if (
        name === 'NotAllowedError' ||
        name === 'PermissionDeniedError' ||
        name === 'NotReadableError' ||
        name === 'TrackStartError'
      ) {
        throw err;
      }
    }
  }

  throw lastErr ?? new Error('Unable to access webcam.');
}

export async function attachStreamToVideo(
  video: HTMLVideoElement,
  stream: MediaStream
): Promise<void> {
  video.srcObject = stream;
  video.muted = true;
  video.playsInline = true;
  video.autoplay = true;

  try {
    await video.play();
  } catch {
    // Autoplay attribute / metadata event handles playback once ready
  }
}

export function formatCameraErrorMessage(err: unknown): string {
  const domErr = err as DOMException;
  if (domErr?.name === 'NotAllowedError' || domErr?.name === 'PermissionDeniedError') {
    return 'Camera permission was denied. Allow camera access in your browser address bar or site settings, then click Retry.';
  }
  if (domErr?.name === 'NotFoundError' || domErr?.name === 'DevicesNotFoundError') {
    return 'No webcam device was found. Connect a camera or check OS privacy settings and click Retry.';
  }
  if (domErr?.name === 'NotReadableError' || domErr?.name === 'TrackStartError') {
    return 'Camera is currently busy in another app or tab. Close other video apps and click Retry.';
  }
  if (domErr?.name === 'SecurityError') {
    return 'Camera access is blocked by iframe or browser security policy. Open the app in a dedicated tab if embedded.';
  }
  return err instanceof Error ? err.message : 'Unable to open webcam.';
}
