import type { NormalizedLandmark } from '@mediapipe/tasks-vision';
import { SignPrediction, TrainedSignSample } from '../types/silentsense';
import { STARTER_PHRASES } from '../data/starterPhrases';

const STORAGE_KEY = 'silentsense_trained_samples_v1';

/**
 * Extracts a body-relative normalised 126-D hand feature vector (21 left + 21 right landmarks)
 * scaled by wrist-to-middle-MCP distance or shoulder width when available.
 */
export function extractHandFeatureVector(
  hands: NormalizedLandmark[][],
  pose?: NormalizedLandmark[]
): number[] {
  const vec = new Array<number>(126).fill(0);

  let originX = 0.5;
  let originY = 0.5;
  let scale = 0.25;

  if (pose && pose.length > 12) {
    const leftShoulder = pose[11];
    const rightShoulder = pose[12];
    originX = (leftShoulder.x + rightShoulder.x) / 2;
    originY = (leftShoulder.y + rightShoulder.y) / 2;
    const shoulderDist = Math.hypot(
      leftShoulder.x - rightShoulder.x,
      leftShoulder.y - rightShoulder.y
    );
    if (shoulderDist > 0.05) {
      scale = shoulderDist;
    }
  }

  // Up to 2 hands (21 landmarks * 3 coords = 63 per hand)
  for (let h = 0; h < Math.min(2, hands.length); h++) {
    const hand = hands[h];
    const offset = h * 63;
    for (let i = 0; i < Math.min(21, hand.length); i++) {
      vec[offset + i * 3] = (hand[i].x - originX) / scale;
      vec[offset + i * 3 + 1] = (hand[i].y - originY) / scale;
      vec[offset + i * 3 + 2] = (hand[i].z ?? 0) / scale;
    }
  }

  return vec;
}

function cosineSimilarity(a: number[], b: number[]): number {
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  if (normA === 0 || normB === 0) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

/**
 * Resamples a landmark sequence to a fixed length for fast DTW / cosine comparison.
 */
function resampleSequence(frames: number[][], targetLen = 16): number[][] {
  if (frames.length === 0) return [];
  if (frames.length === targetLen) return frames;
  const out: number[][] = [];
  for (let i = 0; i < targetLen; i++) {
    const idx = Math.min(
      frames.length - 1,
      Math.floor((i / targetLen) * frames.length)
    );
    out.push(frames[idx]);
  }
  return out;
}

function frameDistance(a: number[], b: number[]): number {
  let sumSq = 0;
  let activeDims = 0;
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== 0 || b[i] !== 0) {
      const d = a[i] - b[i];
      sumSq += d * d;
      activeDims++;
    }
  }
  return activeDims === 0 ? 999 : Math.sqrt(sumSq / activeDims);
}

function sequenceSimilarity(seqA: number[][], seqB: number[][]): number {
  const a = resampleSequence(seqA, 16);
  const b = resampleSequence(seqB, 16);
  if (a.length === 0 || b.length === 0) return 0;

  let totalCos = 0;
  let totalDist = 0;
  for (let i = 0; i < a.length; i++) {
    totalCos += Math.max(0, cosineSimilarity(a[i], b[i]));
    totalDist += frameDistance(a[i], b[i]);
  }
  const avgCos = totalCos / a.length;
  const avgDist = totalDist / a.length;
  // Combine cosine direction with spatial distance penalty
  const distScore = Math.exp(-avgDist * 1.1);
  return avgCos * 0.5 + distScore * 0.5;
}

export function matchSignSequence(
  liveFrames: number[][],
  samples: TrainedSignSample[],
  confidenceThreshold = 0.72
): SignPrediction {
  if (samples.length === 0 || liveFrames.length < 8) {
    return {
      phraseId: null,
      phraseText: samples.length === 0 ? 'No trained phrases yet' : 'Not enough motion',
      confidence: 0,
      isUnsure: true,
    };
  }

  let bestSample: TrainedSignSample | null = null;
  let bestScore = 0;

  for (const sample of samples) {
    const sim = sequenceSimilarity(liveFrames, sample.frames);
    if (sim > bestScore) {
      bestScore = sim;
      bestSample = sample;
    }
  }

  const normalizedConfidence = Math.max(0, Math.min(0.99, bestScore));

  if (!bestSample || normalizedConfidence < confidenceThreshold) {
    return {
      phraseId: null,
      phraseText: 'unsure',
      confidence: normalizedConfidence,
      isUnsure: true,
    };
  }

  const phraseMeta = STARTER_PHRASES.find((p) => p.id === bestSample!.phraseId);

  return {
    phraseId: bestSample.phraseId,
    phraseText: bestSample.phraseText,
    confidence: normalizedConfidence,
    category: phraseMeta?.category,
    isUnsure: false,
  };
}

export function loadTrainedSamples(): TrainedSignSample[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    return JSON.parse(raw) as TrainedSignSample[];
  } catch {
    return [];
  }
}

export function saveTrainedSamples(samples: TrainedSignSample[]): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(samples));
}
