export type PhraseCategory = 'greetings' | 'everyday' | 'hospital';

export type EmotionLabel = 'neutral' | 'positive' | 'distressed';

export type AppMode = 'daily' | 'hospital';

export interface StarterPhrase {
  id: string;
  text: string;
  category: PhraseCategory;
  priority: boolean;
}

export interface EmotionPrediction {
  label: EmotionLabel;
  confidence: number;
  scores: Record<EmotionLabel, number>;
}

export interface SignPrediction {
  phraseId: string | null;
  phraseText: string;
  confidence: number;
  category?: PhraseCategory;
  isUnsure: boolean;
}

export interface FusionResult {
  id: string;
  timestamp: string;
  rawPhrase: string;
  emotion: EmotionLabel;
  emotionConfidence: number;
  signConfidence: number;
  sentence: string;
  isUnsure: boolean;
  isPriority: boolean;
  mode: AppMode;
  source: 'live' | 'simulator';
}

export interface TrainedSignSample {
  id: string;
  phraseId: string;
  phraseText: string;
  frames: number[][];
  createdAt: string;
}
