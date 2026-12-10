import { FilesetResolver, HandLandmarker, HandLandmarkerResult } from '@mediapipe/tasks-vision';
import { NormalizedLandmark } from '../types/signspeak';

export const HAND_CONNECTIONS: Array<[number, number]> = [
  [0, 1], [1, 2], [2, 3], [3, 4],       // Thumb
  [0, 5], [5, 6], [6, 7], [7, 8],       // Index
  [0, 9], [9, 10], [10, 11], [11, 12],  // Middle
  [0, 13], [13, 14], [14, 15], [15, 16],// Ring
  [0, 17], [17, 18], [18, 19], [19, 20],// Pinky
  [5, 9], [9, 13], [13, 17],            // Palm arch
];

export interface HandDetectionOutput {
  landmarks: NormalizedLandmark[][];
  handedness: string[];
  runtimeMode: 'IMAGE' | 'VIDEO';
}

let logFilterInstalled = false;

function installMediaPipeLogFilter(): void {
  if (logFilterInstalled || typeof console === 'undefined') return;
  logFilterInstalled = true;

  const originalError = console.error.bind(console);
  console.error = (...args: unknown[]) => {
    const first = typeof args[0] === 'string' ? args[0] : '';
    if (
      first.includes('Created TensorFlow Lite XNNPACK delegate for CPU') ||
      first.startsWith('INFO: ') ||
      first.includes('All log messages before absl::InitializeLog()')
    ) {
      console.info(...args);
      return;
    }
    originalError(...args);
  };
}

export class MediaPipeHandTracker {
  private landmarker: HandLandmarker | null = null;
  private runningMode: 'IMAGE' | 'VIDEO' = 'IMAGE';
  private lastVideoTimestamp = -1;
  private offscreenCanvas: HTMLCanvasElement | null = null;
  private offscreenCtx: CanvasRenderingContext2D | null = null;
  private initPromise: Promise<void> | null = null;

  public isReady(): boolean {
    return this.landmarker !== null;
  }

  public getRuntimeMode(): 'IMAGE' | 'VIDEO' {
    return this.runningMode;
  }

  public async setPreferredMode(mode: 'IMAGE' | 'VIDEO'): Promise<void> {
    if (this.runningMode === mode) return;
    if (this.landmarker) {
      await this.landmarker.setOptions({ runningMode: mode });
    }
    this.runningMode = mode;
  }

  public async initialize(onStatus?: (message: string) => void): Promise<void> {
    installMediaPipeLogFilter();
    if (this.landmarker) return;
    if (this.initPromise) return this.initPromise;

    this.initPromise = (async () => {
      try {
        onStatus?.('Loading MediaPipe WASM vision runtime...');
        let vision;
        try {
          vision = await FilesetResolver.forVisionTasks('/mediapipe/wasm');
        } catch {
          onStatus?.('Falling back to CDN MediaPipe WASM runtime...');
          vision = await FilesetResolver.forVisionTasks(
            'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.22/wasm'
          );
        }

        onStatus?.('Loading hand landmark model...');
        const modelCandidates = [
          '/mediapipe/hand_landmarker.task',
          'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task',
        ];

        let lastErr: unknown = null;
        for (const modelAssetPath of modelCandidates) {
          try {
            // IMAGE mode with offscreen RGBA frame capture avoids browser <video> texture & timestamp stalls
            this.landmarker = await HandLandmarker.createFromOptions(vision, {
              baseOptions: {
                modelAssetPath,
                delegate: 'CPU',
              },
              runningMode: 'IMAGE',
              numHands: 2,
              minHandDetectionConfidence: 0.35,
              minHandPresenceConfidence: 0.35,
              minTrackingConfidence: 0.35,
            });
            this.runningMode = 'IMAGE';
            onStatus?.('Hand tracking model ready (CPU Frame-Capture runtime)');
            return;
          } catch (err) {
            lastErr = err;
          }
        }

        throw lastErr ?? new Error('Unable to load MediaPipe HandLandmarker model.');
      } catch (err) {
        this.initPromise = null;
        throw err;
      }
    })();

    return this.initPromise;
  }

  private ensureOffscreenCanvas(width: number, height: number): HTMLCanvasElement {
    const targetW = Math.min(width, 480);
    const scale = targetW / width;
    const targetH = Math.max(1, Math.round(height * scale));

    if (!this.offscreenCanvas) {
      this.offscreenCanvas = document.createElement('canvas');
      this.offscreenCtx = this.offscreenCanvas.getContext('2d', { willReadFrequently: true });
    }
    if (this.offscreenCanvas.width !== targetW || this.offscreenCanvas.height !== targetH) {
      this.offscreenCanvas.width = targetW;
      this.offscreenCanvas.height = targetH;
    }
    return this.offscreenCanvas;
  }

  public async detect(video: HTMLVideoElement): Promise<HandDetectionOutput> {
    if (!this.landmarker) {
      throw new Error('Hand tracker is not initialized.');
    }
    if (video.readyState < 2 || video.videoWidth === 0 || video.videoHeight === 0) {
      return { landmarks: [], handedness: [], runtimeMode: this.runningMode };
    }

    const canvas = this.ensureOffscreenCanvas(video.videoWidth, video.videoHeight);
    if (!this.offscreenCtx) {
      throw new Error('Unable to acquire 2D frame-capture context.');
    }
    this.offscreenCtx.drawImage(video, 0, 0, canvas.width, canvas.height);

    let result: HandLandmarkerResult | null = null;

    if (this.runningMode === 'IMAGE') {
      result = this.landmarker.detect(canvas);
    } else {
      try {
        const now = Math.max(Math.round(performance.now()), this.lastVideoTimestamp + 1);
        this.lastVideoTimestamp = now;
        result = this.landmarker.detectForVideo(canvas, now);
      } catch {
        await this.landmarker.setOptions({ runningMode: 'IMAGE' });
        this.runningMode = 'IMAGE';
        result = this.landmarker.detect(canvas);
      }
    }

    const landmarks: NormalizedLandmark[][] = (result?.landmarks || []).map((hand) =>
      hand.map((pt) => ({ x: pt.x, y: pt.y, z: pt.z }))
    );
    const handedness: string[] = (result?.handednesses || []).map(
      (cats) => cats?.[0]?.categoryName ?? 'Hand'
    );

    return {
      landmarks,
      handedness,
      runtimeMode: this.runningMode,
    };
  }

  public dispose(): void {
    try {
      this.landmarker?.close();
    } catch {
      // ignore
    }
    this.landmarker = null;
    this.initPromise = null;
  }
}

/**
 * Draws detected 21-point hand skeletons onto an overlay canvas aligned with the video's
 * aspect-ratio box inside its container (object-contain mapping).
 */
export function drawHandLandmarksOverlay(
  canvas: HTMLCanvasElement,
  video: HTMLVideoElement,
  landmarksList: NormalizedLandmark[][],
  handedness: string[],
  mirror: boolean
): void {
  const rect = canvas.getBoundingClientRect();
  if (rect.width === 0 || rect.height === 0) return;

  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const targetW = Math.round(rect.width * dpr);
  const targetH = Math.round(rect.height * dpr);

  if (canvas.width !== targetW || canvas.height !== targetH) {
    canvas.width = targetW;
    canvas.height = targetH;
  }

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.save();
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  if (landmarksList.length === 0 || video.videoWidth === 0 || video.videoHeight === 0) {
    ctx.restore();
    return;
  }

  // Compute object-contain video box inside canvas
  const videoAspect = video.videoWidth / video.videoHeight;
  const boxAspect = canvas.width / canvas.height;
  let drawW = canvas.width;
  let drawH = canvas.height;
  let offsetX = 0;
  let offsetY = 0;

  if (videoAspect > boxAspect) {
    drawW = canvas.width;
    drawH = canvas.width / videoAspect;
    offsetY = (canvas.height - drawH) / 2;
  } else {
    drawH = canvas.height;
    drawW = canvas.height * videoAspect;
    offsetX = (canvas.width - drawW) / 2;
  }

  const mapPoint = (pt: NormalizedLandmark) => {
    const nx = mirror ? 1 - pt.x : pt.x;
    return {
      x: offsetX + nx * drawW,
      y: offsetY + pt.y * drawH,
    };
  };

  landmarksList.forEach((landmarks, handIdx) => {
    const isRight = handedness[handIdx]?.toLowerCase().includes('right');
    const lineColor = isRight ? 'rgba(59, 130, 246, 0.92)' : 'rgba(139, 92, 246, 0.92)';
    const pointFill = isRight ? '#60A5FA' : '#A78BFA';

    ctx.lineWidth = Math.max(2, 2.5 * dpr);
    ctx.lineCap = 'round';
    ctx.strokeStyle = lineColor;

    for (const [a, b] of HAND_CONNECTIONS) {
      const p1 = mapPoint(landmarks[a]);
      const p2 = mapPoint(landmarks[b]);
      ctx.beginPath();
      ctx.moveTo(p1.x, p1.y);
      ctx.lineTo(p2.x, p2.y);
      ctx.stroke();
    }

    for (let i = 0; i < landmarks.length; i++) {
      const pt = mapPoint(landmarks[i]);
      const isTip = i === 4 || i === 8 || i === 12 || i === 16 || i === 20;
      const radius = (isTip ? 5 : i === 0 ? 5.5 : 3.5) * dpr;

      ctx.beginPath();
      ctx.arc(pt.x, pt.y, radius, 0, Math.PI * 2);
      ctx.fillStyle = isTip ? '#F8FAFC' : pointFill;
      ctx.fill();
      ctx.lineWidth = 1.5 * dpr;
      ctx.strokeStyle = '#0B1120';
      ctx.stroke();
    }
  });

  ctx.restore();
}
