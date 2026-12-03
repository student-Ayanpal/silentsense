import {
  AppMode,
  EmotionPrediction,
  FusionResult,
  SignPrediction,
} from '../types/silentsense';
import { STARTER_PHRASES } from '../data/starterPhrases';

const EMOTION_PHRASE: Record<EmotionPrediction['label'], string> = {
  neutral: 'calm',
  positive: 'happy',
  distressed: 'distressed',
};

/**
 * Late fusion of sign + emotion + mode with safety fallback ("unsure").
 * Matches synopsis rule: say "The signer says ... and seems ..." (never assumes gender).
 */
export function fuseSignAndEmotion(
  sign: SignPrediction,
  emotion: EmotionPrediction,
  mode: AppMode,
  source: 'live' | 'simulator' = 'live',
  threshold = 0.55
): FusionResult {
  const timestamp = new Date().toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });

  if (sign.isUnsure || !sign.phraseId || sign.confidence < threshold) {
    return {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      timestamp,
      rawPhrase: 'unsure',
      emotion: emotion.label,
      emotionConfidence: emotion.confidence,
      signConfidence: sign.confidence,
      sentence:
        mode === 'hospital'
          ? 'Unsure of the sign. Please sign again clearly.'
          : 'Unsure — confidence too low to guess.',
      isUnsure: true,
      isPriority: false,
      mode,
      source,
    };
  }

  const phraseObj = STARTER_PHRASES.find((p) => p.id === sign.phraseId);
  const isPriority = Boolean(phraseObj?.priority);
  const emotionWord = EMOTION_PHRASE[emotion.label];

  const sentence =
    emotion.label === 'neutral'
      ? `The signer says "${sign.phraseText}".`
      : `The signer says "${sign.phraseText}" and seems ${emotionWord}.`;

  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    timestamp,
    rawPhrase: sign.phraseText,
    emotion: emotion.label,
    emotionConfidence: emotion.confidence,
    signConfidence: sign.confidence,
    sentence,
    isUnsure: false,
    isPriority,
    mode,
    source,
  };
}

export function speakSentence(text: string): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.rate = 0.98;
  utterance.pitch = 1.0;
  window.speechSynthesis.speak(utterance);
}
