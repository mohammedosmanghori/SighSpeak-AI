import * as tf from '@tensorflow/tfjs';
import {
  CustomGestureSample,
  NormalizedLandmark,
  RecognitionPrediction,
  SignDefinition,
} from '../types/signspeak';

interface FingerMetrics {
  thumbOpen: number; // 0..1
  indexOpen: number;
  middleOpen: number;
  ringOpen: number;
  pinkyOpen: number;
  thumbIndexPinch: number; // normalized by palm scale
  indexMiddleSpread: number;
  allSpread: number;
  thumbDy: number; // negative = pointing up, positive = pointing down
  thumbAcrossPalm: number; // small = thumb tucked in front of palm
  thumbToIndexMcp: number;
  handTiltHorizontal: number; // 1 = horizontal, 0 = vertical
  indexPointHoriz: boolean;
  wrist: NormalizedLandmark;
  palmCenter: NormalizedLandmark;
  palmSize: number;
}

function dist2D(a: NormalizedLandmark, b: NormalizedLandmark): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function dist3D(a: NormalizedLandmark, b: NormalizedLandmark): number {
  return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

export function extractFeatureVector(landmarks: NormalizedLandmark[]): number[] {
  const wrist = landmarks[0];
  const middleMcp = landmarks[9];
  const palmSize = Math.max(0.03, dist3D(wrist, middleMcp));

  const coords: number[] = [];
  for (let i = 0; i < 21; i++) {
    coords.push((landmarks[i].x - wrist.x) / palmSize);
    coords.push((landmarks[i].y - wrist.y) / palmSize);
    coords.push((landmarks[i].z - wrist.z) / palmSize);
  }

  const m = computeFingerMetrics(landmarks);
  coords.push(
    m.thumbOpen,
    m.indexOpen,
    m.middleOpen,
    m.ringOpen,
    m.pinkyOpen,
    clamp01(m.thumbIndexPinch),
    clamp01(m.indexMiddleSpread),
    clamp01(m.allSpread),
    clamp01((m.thumbDy + 1) / 2),
    clamp01(m.thumbAcrossPalm)
  );

  return coords;
}

function computeFingerExtension(
  landmarks: NormalizedLandmark[],
  mcpIdx: number,
  pipIdx: number,
  tipIdx: number,
  palmSize: number
): number {
  const wrist = landmarks[0];
  const mcp = landmarks[mcpIdx];
  const pip = landmarks[pipIdx];
  const tip = landmarks[tipIdx];

  const tipToWrist = dist2D(tip, wrist) / palmSize;
  const pipToWrist = dist2D(pip, wrist) / palmSize;
  const mcpToTip = dist2D(tip, mcp) / palmSize;

  // Joint straightness angle at PIP
  const v1x = mcp.x - pip.x;
  const v1y = mcp.y - pip.y;
  const v2x = tip.x - pip.x;
  const v2y = tip.y - pip.y;
  const mag1 = Math.hypot(v1x, v1y) || 1;
  const mag2 = Math.hypot(v2x, v2y) || 1;
  const cosAngle = (v1x * v2x + v1y * v2y) / (mag1 * mag2);
  const straightness = clamp01((-cosAngle + 0.15) / 1.1);

  // Reach: tip clearly further from wrist than PIP joint
  const reach = clamp01((tipToWrist - pipToWrist + 0.12) / 0.55);
  const lengthScore = clamp01((mcpToTip - 0.35) / 0.55);

  return clamp01(straightness * 0.45 + reach * 0.35 + lengthScore * 0.2);
}

function computeFingerMetrics(landmarks: NormalizedLandmark[]): FingerMetrics {
  const wrist = landmarks[0];
  const thumbCmc = landmarks[1];
  const thumbMcp = landmarks[2];
  const thumbIp = landmarks[3];
  const thumbTip = landmarks[4];
  const indexMcp = landmarks[5];
  const middleMcp = landmarks[9];
  const ringMcp = landmarks[13];
  const pinkyMcp = landmarks[17];
  const palmSize = Math.max(0.03, dist2D(wrist, middleMcp));

  const palmCenter: NormalizedLandmark = {
    x: (wrist.x + indexMcp.x + middleMcp.x + pinkyMcp.x) / 4,
    y: (wrist.y + indexMcp.y + middleMcp.y + pinkyMcp.y) / 4,
    z: (wrist.z + indexMcp.z + middleMcp.z + pinkyMcp.z) / 4,
  };

  // Accurate thumb extension: distance from ring/pinky knuckles + index knuckle + IP straightness
  const thumbToRingMcp = dist2D(thumbTip, ringMcp) / palmSize;
  const thumbToPinkyMcp = dist2D(thumbTip, pinkyMcp) / palmSize;
  const thumbToIndexMcp = dist2D(thumbTip, indexMcp) / palmSize;

  const tv1x = thumbMcp.x - thumbIp.x;
  const tv1y = thumbMcp.y - thumbIp.y;
  const tv2x = thumbTip.x - thumbIp.x;
  const tv2y = thumbTip.y - thumbIp.y;
  const tMag1 = Math.hypot(tv1x, tv1y) || 1;
  const tMag2 = Math.hypot(tv2x, tv2y) || 1;
  const thumbCos = (tv1x * tv2x + tv1y * tv2y) / (tMag1 * tMag2);
  const thumbStraight = clamp01((-thumbCos + 0.1) / 1.05);

  const thumbOutFromPalm = clamp01((thumbToRingMcp - 0.55) / 0.48);
  const thumbOutFromPinky = clamp01((thumbToPinkyMcp - 0.72) / 0.52);
  const thumbOutFromIndex = clamp01((thumbToIndexMcp - 0.36) / 0.36);

  const thumbOpen = clamp01(
    thumbOutFromPalm * 0.35 +
      thumbOutFromPinky * 0.25 +
      thumbOutFromIndex * 0.2 +
      thumbStraight * 0.2
  );

  // Unused cmc kept clear
  void thumbCmc;

  const indexOpen = computeFingerExtension(landmarks, 5, 6, 8, palmSize);
  const middleOpen = computeFingerExtension(landmarks, 9, 10, 12, palmSize);
  const ringOpen = computeFingerExtension(landmarks, 13, 14, 16, palmSize);
  const pinkyOpen = computeFingerExtension(landmarks, 17, 18, 20, palmSize);

  const thumbIndexPinch = dist2D(landmarks[4], landmarks[8]) / palmSize;
  const indexMiddleSpread = dist2D(landmarks[8], landmarks[12]) / palmSize;
  const middleRingSpread = dist2D(landmarks[12], landmarks[16]) / palmSize;
  const ringPinkySpread = dist2D(landmarks[16], landmarks[20]) / palmSize;
  const allSpread = (indexMiddleSpread + middleRingSpread + ringPinkySpread) / 3;

  const thumbVecY = (thumbTip.y - thumbMcp.y) / Math.max(0.01, dist2D(thumbTip, thumbMcp));
  const thumbAcrossPalm = dist2D(thumbTip, middleMcp) / palmSize;

  const handVecX = Math.abs(middleMcp.x - wrist.x);
  const handVecY = Math.abs(middleMcp.y - wrist.y);
  const handTiltHorizontal = clamp01(handVecX / Math.max(0.001, handVecX + handVecY));

  const idxDx = Math.abs(landmarks[8].x - landmarks[5].x);
  const idxDy = Math.abs(landmarks[8].y - landmarks[5].y);
  const indexPointHoriz = idxDx > idxDy * 1.1;

  return {
    thumbOpen,
    indexOpen,
    middleOpen,
    ringOpen,
    pinkyOpen,
    thumbIndexPinch,
    indexMiddleSpread,
    allSpread,
    thumbDy: thumbVecY,
    thumbAcrossPalm,
    thumbToIndexMcp,
    handTiltHorizontal,
    indexPointHoriz,
    wrist,
    palmCenter,
    palmSize,
  };
}

function matchFinger(actual: number, target: 'open' | 'half' | 'closed'): number {
  if (target === 'open') {
    return clamp01((actual - 0.42) / 0.36);
  }
  if (target === 'closed') {
    return clamp01((0.52 - actual) / 0.32);
  }
  const distFromHalf = Math.abs(actual - 0.50);
  return clamp01(1 - distFromHalf / 0.25);
}

function scoreCoreSignsWithTF(
  hands: NormalizedLandmark[][],
  vocabulary: SignDefinition[]
): Array<{ signId: string; name: string; score: number }> {
  const m1 = computeFingerMetrics(hands[0]);
  const m2 = hands.length > 1 ? computeFingerMetrics(hands[1]) : null;

  const rawScores = vocabulary.map((sign) => {
    if (sign.isCustom) return 0;

    if (sign.handRequirement === 'two-hand') {
      if (!m2) return 0.05;
      const handsProximity =
        dist2D(m1.palmCenter, m2.palmCenter) / Math.max(0.05, (m1.palmSize + m2.palmSize) / 2);
      if (handsProximity > 3.2) return 0.15;

      if (sign.id === 'help') {
        const m1Open = (m1.indexOpen + m1.middleOpen + m1.ringOpen + m1.pinkyOpen) / 4;
        const m2Open = (m2.indexOpen + m2.middleOpen + m2.ringOpen + m2.pinkyOpen) / 4;
        const oneOpenOneClosed = Math.max(
          Math.min(m1Open, 1 - m2Open),
          Math.min(m2Open, 1 - m1Open)
        );
        return clamp01(oneOpenOneClosed * 0.88 + 0.12);
      }

      if (sign.id === 'stop') {
        const m1Open = (m1.indexOpen + m1.middleOpen + m1.ringOpen + m1.pinkyOpen) / 4;
        const m2Open = (m2.indexOpen + m2.middleOpen + m2.ringOpen + m2.pinkyOpen) / 4;
        return clamp01(Math.min(m1Open, m2Open) * 0.92 + 0.06);
      }
    }

    const candidates = m2 ? [m1, m2] : [m1];
    let bestHandScore = 0;

    for (const m of candidates) {
      const fThumb = matchFinger(m.thumbOpen, sign.visual.thumb);
      const fIndex = matchFinger(m.indexOpen, sign.visual.index);
      const fMiddle = matchFinger(m.middleOpen, sign.visual.middle);
      const fRing = matchFinger(m.ringOpen, sign.visual.ring);
      const fPinky = matchFinger(m.pinkyOpen, sign.visual.pinky);

      const baseFingerScore = (fThumb + fIndex + fMiddle + fRing + fPinky) / 5;
      const worstFinger = Math.min(fThumb, fIndex, fMiddle, fRing, fPinky);
      // Penalize signs when any required finger strongly contradicts the posture (prevents random poses matching)
      const consistencyPenalty =
        worstFinger < 0.28 ? 0.42 + 0.58 * (worstFinger / 0.28) : 1.0;

      let score = baseFingerScore * consistencyPenalty;

      switch (sign.id) {
        case 'hello': {
          // Strict open palm: all 5 fingers clearly extended, hand upright, fingers spread
          const minMainOpen = Math.min(m.indexOpen, m.middleOpen, m.ringOpen, m.pinkyOpen);
          if (minMainOpen < 0.52 || m.thumbOpen < 0.42 || m.handTiltHorizontal > 0.64) {
            score = Math.min(score, 0.44);
          } else {
            const spreadBonus = clamp01((m.allSpread - 0.19) / 0.15);
            score = (baseFingerScore * 0.8 + spreadBonus * 0.2) * consistencyPenalty;
          }
          break;
        }
        case 'thank_you': {
          const minMainOpen = Math.min(m.indexOpen, m.middleOpen, m.ringOpen, m.pinkyOpen);
          if (minMainOpen < 0.52 || m.thumbOpen < 0.40) {
            score = Math.min(score, 0.44);
          } else {
            const tightBonus = clamp01((0.24 - m.allSpread) / 0.11);
            score = (baseFingerScore * 0.72 + tightBonus * 0.28) * consistencyPenalty;
          }
          break;
        }
        case 'please': {
          const minMainOpen = Math.min(m.indexOpen, m.middleOpen, m.ringOpen, m.pinkyOpen);
          if (minMainOpen < 0.52 || m.thumbOpen > 0.56) {
            score = Math.min(score, 0.45);
          } else {
            const tightBonus = clamp01((0.26 - m.allSpread) / 0.13);
            score = (baseFingerScore * 0.75 + tightBonus * 0.25) * consistencyPenalty;
          }
          break;
        }
        case 'num_4': {
          const minMainOpen = Math.min(m.indexOpen, m.middleOpen, m.ringOpen, m.pinkyOpen);
          if (minMainOpen < 0.52 || m.thumbOpen > 0.54) {
            score = Math.min(score, 0.45);
          } else {
            const spreadBonus = clamp01((m.allSpread - 0.22) / 0.17);
            score = (baseFingerScore * 0.78 + spreadBonus * 0.22) * consistencyPenalty;
          }
          break;
        }
        case 'peace': {
          const vSpread = clamp01((m.indexMiddleSpread - 0.20) / 0.20);
          const upright = m.indexPointHoriz ? 0.2 : 1.0;
          score = (baseFingerScore * 0.74 + vSpread * 0.16 + upright * 0.1) * consistencyPenalty;
          break;
        }
        case 'num_2': {
          const parallel = clamp01((0.24 - m.indexMiddleSpread) / 0.14);
          const upright = m.indexPointHoriz ? 0.2 : 1.0;
          score = (baseFingerScore * 0.70 + parallel * 0.20 + upright * 0.1) * consistencyPenalty;
          break;
        }
        case 'no': {
          const pinchOrHoriz = m.indexPointHoriz
            ? 0.95
            : clamp01((0.52 - m.thumbIndexPinch) / 0.30);
          score = (baseFingerScore * 0.68 + pinchOrHoriz * 0.32) * consistencyPenalty;
          break;
        }
        case 'good': {
          // Strict Thumbs Up: thumb clearly raised upward while all four other fingers are curled
          const otherMax = Math.max(m.indexOpen, m.middleOpen, m.ringOpen, m.pinkyOpen);
          if (m.thumbDy > -0.15 || m.thumbOpen < 0.45 || otherMax > 0.52) {
            score = Math.min(score, 0.43);
          } else {
            const upBonus = clamp01((-m.thumbDy - 0.28) / 0.45);
            const extendedThumb = clamp01((m.thumbToIndexMcp - 0.48) / 0.30);
            score = (baseFingerScore * 0.55 + upBonus * 0.3 + extendedThumb * 0.15) * consistencyPenalty;
          }
          break;
        }
        case 'bad': {
          const downBonus = clamp01((m.thumbDy - 0.28) / 0.45);
          score = (baseFingerScore * 0.58 + downBonus * 0.42) * consistencyPenalty;
          break;
        }
        case 'ok': {
          const pinch = clamp01((0.46 - m.thumbIndexPinch) / 0.28);
          const otherThree = (fMiddle + fRing + fPinky) / 3;
          score = (pinch * 0.48 + otherThree * 0.52) * (Math.min(fMiddle, fRing, fPinky) < 0.28 ? 0.55 : 1);
          break;
        }
        case 'yes': {
          const uprightFist = 1 - m.handTiltHorizontal * 0.6;
          score = (baseFingerScore * 0.82 + uprightFist * 0.18) * consistencyPenalty;
          break;
        }
        case 'sorry': {
          const tilted = clamp01((m.handTiltHorizontal - 0.35) / 0.35);
          score = (baseFingerScore * 0.72 + tilted * 0.28) * consistencyPenalty;
          break;
        }
        case 'alpha_a': {
          const sideThumb = clamp01((0.62 - m.thumbToIndexMcp) / 0.25);
          const upThumb = clamp01((-m.thumbDy - 0.15) / 0.45);
          score = (baseFingerScore * 0.72 + sideThumb * 0.14 + upThumb * 0.14) * consistencyPenalty;
          break;
        }
        case 'alpha_c': {
          const gap =
            clamp01((m.thumbIndexPinch - 0.38) / 0.35) *
            clamp01((1.65 - m.thumbIndexPinch) / 0.65);
          score = (baseFingerScore * 0.68 + gap * 0.32) * consistencyPenalty;
          break;
        }
        case 'point_me': {
          const horiz = m.indexPointHoriz ? 1 : clamp01(m.handTiltHorizontal * 1.4);
          score = (baseFingerScore * 0.75 + horiz * 0.25) * consistencyPenalty;
          break;
        }
        case 'num_1': {
          const upright = m.indexPointHoriz ? 0.15 : 1 - m.handTiltHorizontal * 0.5;
          score = (baseFingerScore * 0.82 + upright * 0.18) * consistencyPenalty;
          break;
        }
        case 'call_me': {
          const angled = clamp01((m.handTiltHorizontal - 0.32) / 0.35);
          score = (baseFingerScore * 0.75 + angled * 0.25) * consistencyPenalty;
          break;
        }
        case 'alpha_y': {
          const upright = clamp01(1 - m.handTiltHorizontal * 1.1);
          score = (baseFingerScore * 0.78 + upright * 0.22) * consistencyPenalty;
          break;
        }

        default:
          break;
      }

      if (score > bestHandScore) {
        bestHandScore = score;
      }
    }

    return clamp01(bestHandScore);
  });

  const calibrated = tf.tidy(() => {
    const tensor = tf.tensor1d(rawScores);
    return Array.from(tensor.dataSync());
  });

  return vocabulary
    .map((sign, idx) => ({
      signId: sign.id,
      name: sign.name,
      score: calibrated[idx] ?? 0,
    }))
    .sort((a, b) => b.score - a.score);
}

export class TFJSGestureClassifier {
  private customModel: tf.LayersModel | null = null;
  private customSignIds: string[] = [];

  public hasCustomNeuralModel(): boolean {
    return this.customModel !== null && this.customSignIds.length > 0;
  }

  public async trainCustomModel(
    samples: CustomGestureSample[],
    onEpoch?: (epoch: number, loss: number) => void
  ): Promise<{ trainedClasses: number; finalAccuracy: number }> {
    const uniqueIds = Array.from(new Set(samples.map((s) => s.signId)));
    if (uniqueIds.length === 0 || samples.length < 4) {
      this.disposeCustomModel();
      return { trainedClasses: 0, finalAccuracy: 0 };
    }

    const classLabels = uniqueIds.length === 1 ? [uniqueIds[0], '__background__'] : uniqueIds;
    const xsData: number[][] = [];
    const ysIndices: number[] = [];

    for (const sample of samples) {
      const idx = classLabels.indexOf(sample.signId);
      if (idx >= 0) {
        xsData.push(sample.features);
        ysIndices.push(idx);
      }
    }

    if (uniqueIds.length === 1) {
      for (let i = 0; i < Math.min(samples.length, 8); i++) {
        xsData.push(new Array(73).fill(0).map(() => (Math.random() - 0.5) * 0.4));
        ysIndices.push(1);
      }
    }

    const xs = tf.tensor2d(xsData);
    const ys = tf.oneHot(tf.tensor1d(ysIndices, 'int32'), classLabels.length);

    this.disposeCustomModel();
    const model = tf.sequential();
    model.add(tf.layers.dense({ inputShape: [73], units: 64, activation: 'relu' }));
    model.add(tf.layers.dropout({ rate: 0.15 }));
    model.add(tf.layers.dense({ units: 32, activation: 'relu' }));
    model.add(tf.layers.dense({ units: classLabels.length, activation: 'softmax' }));

    model.compile({
      optimizer: tf.train.adam(0.01),
      loss: 'categoricalCrossentropy',
      metrics: ['accuracy'],
    });

    let finalAccuracy = 0;
    await model.fit(xs, ys, {
      epochs: 28,
      batchSize: Math.min(16, xsData.length),
      shuffle: true,
      callbacks: {
        onEpochEnd: (epoch, logs) => {
          finalAccuracy = Number(logs?.acc ?? logs?.accuracy ?? 0);
          onEpoch?.(epoch + 1, Number(logs?.loss ?? 0));
        },
      },
    });

    xs.dispose();
    ys.dispose();

    this.customModel = model;
    this.customSignIds = classLabels;
    return { trainedClasses: uniqueIds.length, finalAccuracy };
  }

  public classify(
    hands: NormalizedLandmark[][],
    handedness: string[],
    vocabulary: SignDefinition[],
    confidenceThreshold: number
  ): RecognitionPrediction {
    if (hands.length === 0) {
      return {
        signId: null,
        label: 'No Hand Detected',
        confidence: 0,
        status: 'no_hand',
        topCandidateName: null,
        topCandidateConfidence: 0,
        handCount: 0,
        handedness: [],
        classifierSource: 'none',
      };
    }

    let customBest: { signId: string; name: string; score: number } | null = null;
    if (this.customModel && this.customSignIds.length > 0) {
      const features = extractFeatureVector(hands[0]);
      const probs = tf.tidy(() => {
        const input = tf.tensor2d([features]);
        const output = this.customModel!.predict(input) as tf.Tensor;
        return Array.from(output.dataSync());
      });

      for (let idx = 0; idx < probs.length; idx++) {
        const p = probs[idx];
        const sid = this.customSignIds[idx];
        if (sid && sid !== '__background__') {
          const def = vocabulary.find((v) => v.id === sid);
          if (def && (!customBest || p > customBest.score)) {
            customBest = { signId: sid, name: def.name, score: p };
          }
        }
      }
    }

    const ranked = scoreCoreSignsWithTF(hands, vocabulary);
    const coreBest = ranked[0] ?? { signId: '', name: 'Unknown', score: 0 };
    const coreSecond = ranked[1] ?? { signId: '', name: 'Unknown', score: 0 };

    const useCustom =
      customBest !== null && customBest.score >= Math.max(coreBest.score, confidenceThreshold);
    const winner = useCustom && customBest ? customBest : coreBest;
    const source: RecognitionPrediction['classifierSource'] = useCustom
      ? 'tfjs-neural'
      : 'geometric-tfjs';

    const marginOk = useCustom || winner.score - coreSecond.score >= 0.02 || winner.score >= confidenceThreshold + 0.08;

    if (winner.score >= confidenceThreshold && marginOk) {
      return {
        signId: winner.signId,
        label: winner.name,
        confidence: winner.score,
        status: 'recognized',
        topCandidateName: winner.name,
        topCandidateConfidence: winner.score,
        handCount: hands.length,
        handedness,
        classifierSource: source,
      };
    }

    const lowConfidenceFloor = Math.max(0.55, confidenceThreshold - 0.09);
    if (winner.score >= lowConfidenceFloor) {
      return {
        signId: null,
        label: 'Low Confidence',
        confidence: winner.score,
        status: 'low_confidence',
        topCandidateName: winner.name,
        topCandidateConfidence: winner.score,
        handCount: hands.length,
        handedness,
        classifierSource: source,
      };
    }

    return {
      signId: null,
      label: 'Unknown Gesture',
      confidence: winner.score,
      status: 'unknown_gesture',
      topCandidateName: winner.name,
      topCandidateConfidence: winner.score,
      handCount: hands.length,
      handedness,
      classifierSource: source,
    };
  }

  public disposeCustomModel(): void {
    try {
      this.customModel?.dispose();
    } catch {
      // ignore
    }
    this.customModel = null;
    this.customSignIds = [];
  }
}
