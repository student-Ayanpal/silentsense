import type { Classifications } from '@mediapipe/tasks-vision';
import { EmotionLabel, EmotionPrediction } from '../types/silentsense';

function getBlendshapeScore(
  categories: Classifications['categories'] | undefined,
  name: string
): number {
  if (!categories) return 0;
  const found = categories.find((c) => c.categoryName === name);
  return found ? found.score : 0;
}

/**
 * Classifies facial emotion into 3 prototype classes (neutral, positive, distressed)
 * using MediaPipe FaceLandmarker blendshapes.
 */
export function classifyEmotionFromBlendshapes(
  blendshapes: Classifications[] | undefined
): EmotionPrediction {
  if (!blendshapes || blendshapes.length === 0) {
    return {
      label: 'neutral',
      confidence: 0.7,
      scores: { neutral: 0.7, positive: 0.15, distressed: 0.15 },
    };
  }

  const cats = blendshapes[0].categories;

  const smile =
    (getBlendshapeScore(cats, 'mouthSmileLeft') +
      getBlendshapeScore(cats, 'mouthSmileRight')) /
    2;

  const frown =
    (getBlendshapeScore(cats, 'mouthFrownLeft') +
      getBlendshapeScore(cats, 'mouthFrownRight')) /
    2;
  const browDown =
    (getBlendshapeScore(cats, 'browDownLeft') +
      getBlendshapeScore(cats, 'browDownRight')) /
    2;
  const browInnerUp = getBlendshapeScore(cats, 'browInnerUp');
  const eyeWide =
    (getBlendshapeScore(cats, 'eyeWideLeft') +
      getBlendshapeScore(cats, 'eyeWideRight')) /
    2;

  const positiveRaw = Math.min(1, smile * 1.45);
  const distressedRaw = Math.min(
    1,
    frown * 1.3 + browDown * 0.9 + browInnerUp * 0.7 + eyeWide * 0.35
  );
  const neutralRaw = Math.max(0.15, 1 - Math.max(positiveRaw, distressedRaw) * 1.1);

  const sum = positiveRaw + distressedRaw + neutralRaw;
  const scores: Record<EmotionLabel, number> = {
    neutral: neutralRaw / sum,
    positive: positiveRaw / sum,
    distressed: distressedRaw / sum,
  };

  let bestLabel: EmotionLabel = 'neutral';
  let bestScore = scores.neutral;

  if (scores.positive > bestScore && positiveRaw > 0.25) {
    bestLabel = 'positive';
    bestScore = scores.positive;
  }
  if (scores.distressed > bestScore && distressedRaw > 0.28) {
    bestLabel = 'distressed';
    bestScore = scores.distressed;
  }

  return {
    label: bestLabel,
    confidence: Math.min(0.98, Math.max(0.4, bestScore)),
    scores,
  };
}
