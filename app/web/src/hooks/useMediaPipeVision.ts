import { useCallback, useEffect, useRef, useState } from 'react';
import {
  DrawingUtils,
  FaceLandmarker,
  FilesetResolver,
  HandLandmarker,
  PoseLandmarker,
} from '@mediapipe/tasks-vision';
import { EmotionPrediction } from '../types/silentsense';
import { classifyEmotionFromBlendshapes } from '../lib/emotion';
import { extractHandFeatureVector } from '../lib/signMatcher';

const WASM_URL =
  'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.21/wasm';
const HAND_MODEL =
  'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';
const FACE_MODEL =
  'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';
const POSE_MODEL =
  'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task';

export interface VisionState {
  isModelLoading: boolean;
  isModelsReady: boolean;
  isCameraActive: boolean;
  error: string | null;
  fps: number;
  handsDetected: number;
  faceDetected: boolean;
  poseDetected: boolean;
  emotion: EmotionPrediction;
}

export function useMediaPipeVision() {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const handLandmarkerRef = useRef<HandLandmarker | null>(null);
  const faceLandmarkerRef = useRef<FaceLandmarker | null>(null);
  const poseLandmarkerRef = useRef<PoseLandmarker | null>(null);

  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const lastFrameTimeRef = useRef<number>(performance.now());
  const frameCountRef = useRef<number>(0);

  // Rolling buffer of recent normalised hand+pose feature vectors (last ~45 frames)
  const featureBufferRef = useRef<number[][]>([]);
  // Active recording buffer when training a phrase
  const recordingBufferRef = useRef<number[][] | null>(null);

  const [state, setState] = useState<VisionState>({
    isModelLoading: false,
    isModelsReady: false,
    isCameraActive: false,
    error: null,
    fps: 0,
    handsDetected: 0,
    faceDetected: false,
    poseDetected: false,
    emotion: {
      label: 'neutral',
      confidence: 0.75,
      scores: { neutral: 0.75, positive: 0.125, distressed: 0.125 },
    },
  });

  const initModels = useCallback(async () => {
    if (handLandmarkerRef.current && faceLandmarkerRef.current) return true;

    setState((s) => ({ ...s, isModelLoading: true, error: null }));
    try {
      const vision = await FilesetResolver.forVisionTasks(WASM_URL);

      const [hand, face, pose] = await Promise.all([
        HandLandmarker.createFromOptions(vision, {
          baseOptions: { modelAssetPath: HAND_MODEL, delegate: 'GPU' },
          runningMode: 'VIDEO',
          numHands: 2,
        }),
        FaceLandmarker.createFromOptions(vision, {
          baseOptions: { modelAssetPath: FACE_MODEL, delegate: 'GPU' },
          runningMode: 'VIDEO',
          outputFaceBlendshapes: true,
          numFaces: 1,
        }),
        PoseLandmarker.createFromOptions(vision, {
          baseOptions: { modelAssetPath: POSE_MODEL, delegate: 'GPU' },
          runningMode: 'VIDEO',
          numPoses: 1,
        }),
      ]);

      handLandmarkerRef.current = hand;
      faceLandmarkerRef.current = face;
      poseLandmarkerRef.current = pose;

      setState((s) => ({
        ...s,
        isModelLoading: false,
        isModelsReady: true,
      }));
      return true;
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Failed to load MediaPipe vision models.';
      setState((s) => ({ ...s, isModelLoading: false, error: msg }));
      return false;
    }
  }, []);

  const processFrame = useCallback(() => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas || video.readyState < 2) {
      rafRef.current = requestAnimationFrame(processFrame);
      return;
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    if (canvas.width !== video.videoWidth || canvas.height !== video.videoHeight) {
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
    }

    const now = performance.now();
    const handRes = handLandmarkerRef.current?.detectForVideo(video, now);
    const faceRes = faceLandmarkerRef.current?.detectForVideo(video, now);
    const poseRes = poseLandmarkerRef.current?.detectForVideo(video, now);

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const drawingUtils = new DrawingUtils(ctx);

    // Draw Pose (subtle slate/indigo)
    if (poseRes?.landmarks?.[0]) {
      drawingUtils.drawConnectors(
        poseRes.landmarks[0],
        PoseLandmarker.POSE_CONNECTIONS,
        { color: 'rgba(99, 102, 241, 0.45)', lineWidth: 2 }
      );
    }

    // Draw Face contours (subtle cyan)
    if (faceRes?.faceLandmarks?.[0]) {
      drawingUtils.drawConnectors(
        faceRes.faceLandmarks[0],
        FaceLandmarker.FACE_LANDMARKS_FACE_OVAL,
        { color: 'rgba(45, 212, 191, 0.4)', lineWidth: 1.5 }
      );
      drawingUtils.drawConnectors(
        faceRes.faceLandmarks[0],
        FaceLandmarker.FACE_LANDMARKS_LIPS,
        { color: 'rgba(45, 212, 191, 0.65)', lineWidth: 1.5 }
      );
    }

    // Draw Hands (bright teal + amber landmarks)
    const hands = handRes?.landmarks ?? [];
    for (const hand of hands) {
      drawingUtils.drawConnectors(hand, HandLandmarker.HAND_CONNECTIONS, {
        color: '#14b8a6',
        lineWidth: 3,
      });
      drawingUtils.drawLandmarks(hand, {
        color: '#f59e0b',
        radius: 3.5,
      });
    }

    // Extract normalised feature vector if at least 1 hand is visible
    if (hands.length > 0) {
      const vec = extractHandFeatureVector(hands, poseRes?.landmarks?.[0]);
      featureBufferRef.current.push(vec);
      if (featureBufferRef.current.length > 45) {
        featureBufferRef.current.shift();
      }
      if (recordingBufferRef.current !== null) {
        recordingBufferRef.current.push(vec);
      }
    }

    const emotionPred = classifyEmotionFromBlendshapes(faceRes?.faceBlendshapes);

    frameCountRef.current += 1;
    const elapsed = now - lastFrameTimeRef.current;
    if (elapsed >= 500) {
      const currentFps = Math.round((frameCountRef.current * 1000) / elapsed);
      frameCountRef.current = 0;
      lastFrameTimeRef.current = now;

      setState((s) => ({
        ...s,
        fps: currentFps,
        handsDetected: hands.length,
        faceDetected: Boolean(faceRes?.faceLandmarks?.length),
        poseDetected: Boolean(poseRes?.landmarks?.length),
        emotion: emotionPred,
      }));
    }

    rafRef.current = requestAnimationFrame(processFrame);
  }, []);

  const startCamera = useCallback(async () => {
    const ok = await initModels();
    if (!ok) return;

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: 'user' },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setState((s) => ({ ...s, isCameraActive: true, error: null }));
      rafRef.current = requestAnimationFrame(processFrame);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Camera permission denied or webcam unavailable.';
      setState((s) => ({ ...s, error: msg }));
    }
  }, [initModels, processFrame]);

  const stopCamera = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setState((s) => ({
      ...s,
      isCameraActive: false,
      fps: 0,
      handsDetected: 0,
      faceDetected: false,
      poseDetected: false,
    }));
  }, []);

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, [stopCamera]);

  const getRecentFrames = useCallback(() => {
    return [...featureBufferRef.current];
  }, []);

  const clearRecentFrames = useCallback(() => {
    featureBufferRef.current = [];
  }, []);

  const startRecordingSample = useCallback(() => {
    recordingBufferRef.current = [];
  }, []);

  const stopRecordingSample = useCallback((): number[][] => {
    const frames = recordingBufferRef.current ?? [];
    recordingBufferRef.current = null;
    return frames;
  }, []);

  return {
    videoRef,
    canvasRef,
    state,
    startCamera,
    stopCamera,
    getRecentFrames,
    clearRecentFrames,
    startRecordingSample,
    stopRecordingSample,
  };
}
