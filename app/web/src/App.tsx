import { ChangeEvent, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Camera,
  CameraOff,
  CheckCircle2,
  Cpu,
  Download,
  Hand,
  HeartPulse,
  History,
  MessageSquare,
  ShieldAlert,
  Smartphone,
  Sparkles,
  Trash2,
  Upload,
  Video,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useMediaPipeVision } from './hooks/useMediaPipeVision';
import { STARTER_PHRASES } from './data/starterPhrases';
import {
  AppMode,
  EmotionLabel,
  FusionResult,
  TrainedSignSample,
} from './types/silentsense';
import {
  loadTrainedSamples,
  matchSignSequence,
  saveTrainedSamples,
} from './lib/signMatcher';
import { fuseSignAndEmotion, speakSentence } from './lib/fusion';

const EMOTION_BADGE: Record<
  EmotionLabel,
  { label: string; color: string; bg: string }
> = {
  neutral: {
    label: 'Neutral / Calm',
    color: 'text-slate-200',
    bg: 'bg-slate-800 border-slate-700',
  },
  positive: {
    label: 'Positive / Happy',
    color: 'text-emerald-300',
    bg: 'bg-emerald-950/70 border-emerald-700/60',
  },
  distressed: {
    label: 'Distressed / Worried',
    color: 'text-amber-300',
    bg: 'bg-amber-950/70 border-amber-700/60',
  },
};

export function App() {
  const {
    videoRef,
    canvasRef,
    state: vision,
    startCamera,
    stopCamera,
    getRecentFrames,
    clearRecentFrames,
    startRecordingSample,
    stopRecordingSample,
  } = useMediaPipeVision();

  const [mode, setMode] = useState<AppMode>('daily');
  const [ttsEnabled, setTtsEnabled] = useState(true);
  const [activeTab, setActiveTab] = useState<'trainer' | 'simulator'>('trainer');
  const [samples, setSamples] = useState<TrainedSignSample[]>(() =>
    loadTrainedSamples()
  );
  const [selectedPhraseId, setSelectedPhraseId] = useState<string>('need_help');
  const [isRecordingSample, setIsRecordingSample] = useState(false);
  const [simEmotion, setSimEmotion] = useState<EmotionLabel>('distressed');
  const [latestResult, setLatestResult] = useState<FusionResult | null>(null);
  const [history, setHistory] = useState<FusionResult[]>([]);
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const sampleCountsByPhrase = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const s of samples) {
      counts[s.phraseId] = (counts[s.phraseId] ?? 0) + 1;
    }
    return counts;
  }, [samples]);

  const handleRecordSample = () => {
    if (!vision.isCameraActive) {
      setStatusNote('Start the camera first to record a sign sample.');
      return;
    }
    const phrase = STARTER_PHRASES.find((p) => p.id === selectedPhraseId);
    if (!phrase) return;

    setStatusNote(`Recording "${phrase.text}" for 2 seconds...`);
    setIsRecordingSample(true);
    startRecordingSample();

    setTimeout(() => {
      const frames = stopRecordingSample();
      setIsRecordingSample(false);

      if (frames.length < 8) {
        setStatusNote(
          'Not enough hand frames captured. Keep your hands visible in frame and try again.'
        );
        return;
      }

      const newSample: TrainedSignSample = {
        id: `${Date.now()}`,
        phraseId: phrase.id,
        phraseText: phrase.text,
        frames,
        createdAt: new Date().toISOString(),
      };
      const updated = [...samples, newSample];
      setSamples(updated);
      saveTrainedSamples(updated);
      setStatusNote(
        `Saved sample for "${phrase.text}" (${frames.length} frames).`
      );
    }, 2000);
  };

  const handleRecogniseLive = () => {
    if (!vision.isCameraActive) {
      setStatusNote('Start the camera first to recognise live signs.');
      return;
    }
    const frames = getRecentFrames();
    const signPred = matchSignSequence(frames, samples, 0.72);
    const fused = fuseSignAndEmotion(signPred, vision.emotion, mode, 'live', 0.72);

    clearRecentFrames();
    setLatestResult(fused);
    setHistory((prev) => [fused, ...prev].slice(0, 15));
    if (ttsEnabled) {
      speakSentence(fused.sentence);
    }
  };

  const handleSimulate = (phraseId: string | 'unsure') => {
    const emotionPred = {
      label: simEmotion,
      confidence: 0.88,
      scores: {
        neutral: simEmotion === 'neutral' ? 0.88 : 0.06,
        positive: simEmotion === 'positive' ? 0.88 : 0.06,
        distressed: simEmotion === 'distressed' ? 0.88 : 0.06,
      },
    };

    if (phraseId === 'unsure') {
      const fused = fuseSignAndEmotion(
        { phraseId: null, phraseText: 'unsure', confidence: 0.34, isUnsure: true },
        emotionPred,
        mode,
        'simulator'
      );
      setLatestResult(fused);
      setHistory((prev) => [fused, ...prev].slice(0, 15));
      if (ttsEnabled) speakSentence(fused.sentence);
      return;
    }

    const phrase = STARTER_PHRASES.find((p) => p.id === phraseId);
    if (!phrase) return;

    const fused = fuseSignAndEmotion(
      {
        phraseId: phrase.id,
        phraseText: phrase.text,
        confidence: 0.91,
        category: phrase.category,
        isUnsure: false,
      },
      emotionPred,
      mode,
      'simulator'
    );
    setLatestResult(fused);
    setHistory((prev) => [fused, ...prev].slice(0, 15));
    if (ttsEnabled) speakSentence(fused.sentence);
  };

  const handleExportSamples = () => {
    const blob = new Blob([JSON.stringify(samples, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'silentsense_phrase_samples.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportSamples = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as TrainedSignSample[];
        if (!Array.isArray(parsed)) throw new Error('Invalid JSON format');
        const merged = [...samples, ...parsed];
        setSamples(merged);
        saveTrainedSamples(merged);
        setStatusNote(`Imported ${parsed.length} samples from ${file.name}.`);
      } catch {
        setStatusNote('Could not import JSON: invalid sample file.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleClearSamples = () => {
    setSamples([]);
    saveTrainedSamples([]);
    setStatusNote('Cleared all locally saved phrase samples.');
  };

  const emotionStyle = EMOTION_BADGE[vision.emotion.label];

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      {/* Top Header */}
      <header className="border-b border-slate-800/80 bg-slate-900/70 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-500/15 text-teal-400 ring-1 ring-teal-500/30">
              <Hand className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-lg font-bold tracking-tight text-white">
                  Silent<span className="text-teal-400">Sense</span>
                </h1>
                <span className="rounded-full bg-teal-500/15 px-2.5 py-0.5 text-xs font-medium text-teal-300 ring-1 ring-teal-500/30">
                  Phase 1 · Web App (Deaf → Hearing)
                </span>
              </div>
              <p className="text-xs text-slate-400">
                Real-time ISL + Facial Emotion Bridge · Team CodeBlooded
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {/* Mode Switch */}
            <div className="flex rounded-lg bg-slate-800/90 p-1 ring-1 ring-slate-700">
              <button
                onClick={() => setMode('daily')}
                className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition ${
                  mode === 'daily'
                    ? 'bg-teal-500 text-slate-950 shadow'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <MessageSquare className="h-3.5 w-3.5" />
                Daily Mode
              </button>
              <button
                onClick={() => setMode('hospital')}
                className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition ${
                  mode === 'hospital'
                    ? 'bg-rose-500 text-white shadow'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <HeartPulse className="h-3.5 w-3.5" />
                Hospital / Emergency
              </button>
            </div>

            {/* TTS Toggle */}
            <button
              onClick={() => setTtsEnabled((v) => !v)}
              className={`flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium ring-1 transition ${
                ttsEnabled
                  ? 'bg-indigo-500/20 text-indigo-300 ring-indigo-500/40'
                  : 'bg-slate-800 text-slate-400 ring-slate-700'
              }`}
              title="Toggle Voice Output (TTS)"
            >
              {ttsEnabled ? (
                <Volume2 className="h-4 w-4" />
              ) : (
                <VolumeX className="h-4 w-4" />
              )}
              Voice {ttsEnabled ? 'On' : 'Off'}
            </button>

            {/* Future Mobile Badge */}
            <div className="hidden items-center gap-1.5 rounded-lg bg-slate-800/60 px-3 py-2 text-xs text-slate-400 ring-1 ring-slate-700/70 xl:flex">
              <Smartphone className="h-3.5 w-3.5 text-indigo-400" />
              Future: Android App
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto grid max-w-7xl grid-cols-1 gap-6 px-4 py-6 sm:px-6 lg:grid-cols-12">
        {/* Left Column: Camera + MediaPipe Landmarks */}
        <section className="space-y-4 lg:col-span-7">
          <div className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-900 shadow-xl">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 px-4 py-3">
              <div className="flex items-center gap-2">
                <Video className="h-4 w-4 text-teal-400" />
                <span className="text-sm font-semibold text-white">
                  Live Camera & MediaPipe Landmarks
                </span>
              </div>
              <div className="flex items-center gap-2 text-xs">
                <span className="rounded-md bg-slate-800 px-2 py-1 text-slate-300">
                  {vision.fps} FPS
                </span>
                <span
                  className={`rounded-md px-2 py-1 ${
                    vision.handsDetected > 0
                      ? 'bg-teal-500/20 text-teal-300'
                      : 'bg-slate-800 text-slate-400'
                  }`}
                >
                  Hands: {vision.handsDetected}
                </span>
                <span
                  className={`rounded-md px-2 py-1 ${
                    vision.faceDetected
                      ? 'bg-indigo-500/20 text-indigo-300'
                      : 'bg-slate-800 text-slate-400'
                  }`}
                >
                  Face: {vision.faceDetected ? 'OK' : '--'}
                </span>
              </div>
            </div>

            {/* Video + Canvas Overlay */}
            <div className="relative aspect-video w-full bg-slate-950">
              <video
                ref={videoRef}
                playsInline
                muted
                className="h-full w-full -scale-x-100 object-cover"
              />
              <canvas
                ref={canvasRef}
                className="pointer-events-none absolute inset-0 h-full w-full -scale-x-100 object-cover"
              />

              {!vision.isCameraActive && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-slate-950/85 p-6 text-center">
                  <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-800 text-teal-400">
                    <Camera className="h-7 w-7" />
                  </div>
                  <div>
                    <p className="text-base font-semibold text-white">
                      Camera is off
                    </p>
                    <p className="mt-1 max-w-md text-xs text-slate-400">
                      Click <strong>Start Camera</strong> to run MediaPipe Hands,
                      Pose, and Face Landmarker in real time on your browser.
                    </p>
                  </div>
                </div>
              )}

              {vision.isModelLoading && (
                <div className="absolute inset-0 flex items-center justify-center bg-slate-950/75">
                  <div className="flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-3 text-sm text-teal-300 ring-1 ring-teal-500/30">
                    <Cpu className="h-4 w-4 animate-spin" />
                    Loading MediaPipe Vision Models...
                  </div>
                </div>
              )}
            </div>

            {/* Camera Action Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-800 bg-slate-900/90 px-4 py-3">
              <div className="flex flex-wrap items-center gap-2">
                {!vision.isCameraActive ? (
                  <button
                    onClick={startCamera}
                    disabled={vision.isModelLoading}
                    className="flex items-center gap-2 rounded-xl bg-teal-500 px-4 py-2 text-sm font-semibold text-slate-950 transition hover:bg-teal-400 disabled:opacity-50"
                  >
                    <Camera className="h-4 w-4" />
                    Start Camera
                  </button>
                ) : (
                  <button
                    onClick={stopCamera}
                    className="flex items-center gap-2 rounded-xl bg-slate-800 px-4 py-2 text-sm font-semibold text-slate-200 ring-1 ring-slate-700 transition hover:bg-slate-700"
                  >
                    <CameraOff className="h-4 w-4" />
                    Stop Camera
                  </button>
                )}

                <button
                  onClick={handleRecogniseLive}
                  disabled={!vision.isCameraActive}
                  className="flex items-center gap-2 rounded-xl bg-indigo-500 px-4 py-2 text-sm font-semibold text-white transition hover:bg-indigo-400 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <Sparkles className="h-4 w-4" />
                  Recognise Sign Now
                </button>
              </div>

              {/* Live Emotion Pill */}
              <div
                className={`flex items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-medium ${emotionStyle.bg} ${emotionStyle.color}`}
              >
                <Activity className="h-3.5 w-3.5" />
                <span>Emotion: {emotionStyle.label}</span>
                <span className="opacity-75">
                  ({Math.round(vision.emotion.confidence * 100)}%)
                </span>
              </div>
            </div>
          </div>

          {vision.error && (
            <div className="flex items-center gap-2 rounded-xl border border-rose-500/40 bg-rose-950/50 px-4 py-3 text-xs text-rose-200">
              <AlertTriangle className="h-4 w-4 shrink-0 text-rose-400" />
              {vision.error}
            </div>
          )}

          {statusNote && (
            <div className="flex items-center justify-between rounded-xl border border-teal-500/30 bg-teal-950/30 px-4 py-2.5 text-xs text-teal-200">
              <span>{statusNote}</span>
              <button
                onClick={() => setStatusNote(null)}
                className="text-teal-400 hover:text-teal-200"
              >
                Dismiss
              </button>
            </div>
          )}
        </section>

        {/* Right Column: Live Output + Trainer / Simulator + History */}
        <section className="space-y-5 lg:col-span-5">
          {/* Live Output Card */}
          <div
            className={`rounded-2xl border p-5 shadow-xl transition ${
              latestResult?.isUnsure
                ? 'border-amber-500/50 bg-amber-950/20'
                : latestResult?.isPriority && mode === 'hospital'
                  ? 'border-rose-500/60 bg-rose-950/25'
                  : 'border-slate-800 bg-slate-900'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Hearing Output (Sentence + Voice)
              </span>
              {latestResult && (
                <button
                  onClick={() => speakSentence(latestResult.sentence)}
                  className="flex items-center gap-1 rounded-lg bg-slate-800 px-2.5 py-1 text-xs font-medium text-teal-300 hover:bg-slate-700"
                >
                  <Volume2 className="h-3.5 w-3.5" />
                  Speak
                </button>
              )}
            </div>

            {latestResult ? (
              <div className="mt-3 space-y-3">
                {latestResult.isPriority && mode === 'hospital' && (
                  <div className="inline-flex items-center gap-1.5 rounded-full bg-rose-500/20 px-2.5 py-0.5 text-xs font-semibold text-rose-300 ring-1 ring-rose-500/40">
                    <ShieldAlert className="h-3.5 w-3.5" />
                    Hospital Priority Phrase
                  </div>
                )}

                <p className="text-xl font-semibold leading-snug text-white">
                  {latestResult.sentence}
                </p>

                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="rounded-md bg-slate-800 px-2.5 py-1 text-slate-300">
                    Raw Phrase:{' '}
                    <strong className="text-white">
                      {latestResult.rawPhrase}
                    </strong>
                  </span>
                  <span className="rounded-md bg-slate-800 px-2.5 py-1 text-slate-300">
                    Sign Conf:{' '}
                    <strong className="text-teal-300">
                      {Math.round(latestResult.signConfidence * 100)}%
                    </strong>
                  </span>
                  <span className="rounded-md bg-slate-800 px-2.5 py-1 text-slate-300">
                    Emotion:{' '}
                    <strong className="text-indigo-300">
                      {latestResult.emotion}
                    </strong>
                  </span>
                </div>
              </div>
            ) : (
              <p className="mt-3 text-sm text-slate-400">
                No sign recognised yet. Train a phrase below and click{' '}
                <strong>Recognise Sign Now</strong>, or use the{' '}
                <strong>Demo Simulator</strong> tab.
              </p>
            )}
          </div>

          {/* Trainer / Simulator Tabs */}
          <div className="rounded-2xl border border-slate-800 bg-slate-900 p-4">
            <div className="mb-4 flex gap-2 border-b border-slate-800 pb-3">
              <button
                onClick={() => setActiveTab('trainer')}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  activeTab === 'trainer'
                    ? 'bg-teal-500/20 text-teal-300 ring-1 ring-teal-500/40'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Quick Phrase Trainer ({samples.length} samples)
              </button>
              <button
                onClick={() => setActiveTab('simulator')}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  activeTab === 'simulator'
                    ? 'bg-indigo-500/20 text-indigo-300 ring-1 ring-indigo-500/40'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Demo Simulator (Backup)
              </button>
            </div>

            {activeTab === 'trainer' ? (
              <div className="space-y-3">
                <p className="text-xs text-slate-400">
                  Record 2–3 quick 2-second samples per starter phrase so the
                  live matcher recognises your signs in real time.
                </p>

                <div className="flex flex-col gap-2 sm:flex-row">
                  <select
                    value={selectedPhraseId}
                    onChange={(e) => setSelectedPhraseId(e.target.value)}
                    className="flex-1 rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-teal-500 focus:outline-none"
                  >
                    {STARTER_PHRASES.map((p) => (
                      <option key={p.id} value={p.id}>
                        [{p.category.toUpperCase()}] {p.text} (
                        {sampleCountsByPhrase[p.id] ?? 0} samples)
                      </option>
                    ))}
                  </select>

                  <button
                    onClick={handleRecordSample}
                    disabled={isRecordingSample || !vision.isCameraActive}
                    className="flex items-center justify-center gap-1.5 rounded-xl bg-teal-500 px-4 py-2 text-xs font-semibold text-slate-950 transition hover:bg-teal-400 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    {isRecordingSample ? 'Recording...' : 'Record 2s'}
                  </button>
                </div>

                <div className="flex items-center justify-between pt-1 text-xs text-slate-400">
                  <div className="flex items-center gap-3">
                    <button
                      onClick={handleExportSamples}
                      disabled={samples.length === 0}
                      className="flex items-center gap-1 text-teal-400 hover:text-teal-300 disabled:opacity-40"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Export JSON
                    </button>
                    <button
                      onClick={() => fileInputRef.current?.click()}
                      className="flex items-center gap-1 text-indigo-400 hover:text-indigo-300"
                    >
                      <Upload className="h-3.5 w-3.5" />
                      Import JSON
                    </button>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept=".json,application/json"
                      onChange={handleImportSamples}
                      className="hidden"
                    />
                  </div>
                  <button
                    onClick={handleClearSamples}
                    disabled={samples.length === 0}
                    className="flex items-center gap-1 text-rose-400 hover:text-rose-300 disabled:opacity-40"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Clear Samples
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-slate-400">
                    Simulated Emotion:
                  </span>
                  <div className="flex gap-1.5">
                    {(['neutral', 'positive', 'distressed'] as EmotionLabel[]).map(
                      (em) => (
                        <button
                          key={em}
                          onClick={() => setSimEmotion(em)}
                          className={`rounded-md px-2.5 py-1 text-xs font-medium capitalize ${
                            simEmotion === em
                              ? 'bg-indigo-500 text-white'
                              : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                          }`}
                        >
                          {em}
                        </button>
                      )
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  {[
                    'need_help',
                    'have_pain',
                    'hello',
                    'thank_you',
                    'medicine',
                    'doctor',
                  ].map((id) => {
                    const p = STARTER_PHRASES.find((x) => x.id === id)!;
                    return (
                      <button
                        key={id}
                        onClick={() => handleSimulate(id)}
                        className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-left text-xs font-medium text-slate-200 transition hover:border-teal-500/60 hover:text-white"
                      >
                        {p.text}
                      </button>
                    );
                  })}
                </div>

                <button
                  onClick={() => handleSimulate('unsure')}
                  className="w-full rounded-xl border border-amber-500/40 bg-amber-950/30 px-3 py-2 text-xs font-semibold text-amber-300 transition hover:bg-amber-950/50"
                >
                  Test Low-Confidence (&quot;unsure&quot; Safety Rule)
                </button>
              </div>
            )}
          </div>

          {/* Conversation History */}
          <div className="rounded-2xl border border-slate-800 bg-slate-900 p-4">
            <div className="mb-3 flex items-center gap-2">
              <History className="h-4 w-4 text-slate-400" />
              <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Conversation Log
              </h2>
            </div>
            {history.length === 0 ? (
              <p className="text-xs text-slate-500">No utterances logged yet.</p>
            ) : (
              <ul className="max-h-48 space-y-2 overflow-y-auto pr-1">
                {history.map((item) => (
                  <li
                    key={item.id}
                    className="rounded-xl border border-slate-800 bg-slate-950/70 px-3 py-2 text-xs"
                  >
                    <div className="flex items-center justify-between text-[11px] text-slate-500">
                      <span>{item.timestamp}</span>
                      <span className="uppercase">
                        {item.mode} · {item.source}
                      </span>
                    </div>
                    <p className="mt-1 font-medium text-slate-200">
                      {item.sentence}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      </main>
    </div>
  );
}

export default App;
