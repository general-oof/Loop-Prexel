import { useEffect, useRef, useCallback, useState } from 'react';
import { useAppStore } from '../store/appStore';
import type { UserSettings, CaptureContextMode } from '../types/electron';

const FALLBACK_SETTINGS: UserSettings = {
    reminder: { mode: 'daily', basis: 'clock', time: '10:00', lastTriggeredAt: null },
    hotkeys: { capture: { keys: [29, 56], holdMs: 250 }, dashboard: { keys: [56, 57] } },
    cooldowns: { afterCaptureMs: 5 * 60 * 1000, afterDismissMs: 30 * 60 * 1000, afterShownMs: 5 * 60 * 1000 },
    captureContext: { mode: 'current', customPlatform: '' },
};

function Overlay() {
    const { overlayState, setOverlayState, setAudioLevel } = useAppStore();
    const mediaRecorderRef = useRef<MediaRecorder | null>(null);
    const audioChunksRef = useRef<Blob[]>([]);
    const analyserRef = useRef<AnalyserNode | null>(null);
    const streamRef = useRef<MediaStream | null>(null);
    const recordingStartRef = useRef<number>(0);
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const animFrameRef = useRef<number>(0);
    const waveformTickRef = useRef<number>(0);

    const isRecordingRequestRef = useRef<boolean>(false);
    const [captureMode, setCaptureMode] = useState<CaptureContextMode>('current');
    const [customPlatform, setCustomPlatform] = useState('');

    const resolveContextForCapture = useCallback((context: any) => {
        if (captureMode === 'none') {
            return {
                ...context,
                appName: 'Global',
                windowTitle: 'Quick Note',
                url: undefined,
                domain: undefined,
            };
        }
        if (captureMode === 'custom') {
            const platform = customPlatform.trim() || 'Custom';
            return {
                ...context,
                appName: platform,
                windowTitle: `${platform} — Manual Context`,
                url: undefined,
                domain: undefined,
            };
        }
        return context;
    }, [captureMode, customPlatform]);

    useEffect(() => {
        window.loopAPI.getUserSettings()
            .then((settings) => {
                const safe = settings || FALLBACK_SETTINGS;
                setCaptureMode(safe.captureContext.mode);
                setCustomPlatform(safe.captureContext.customPlatform || '');
            })
            .catch(() => {
                setCaptureMode(FALLBACK_SETTINGS.captureContext.mode);
                setCustomPlatform(FALLBACK_SETTINGS.captureContext.customPlatform);
            });
    }, []);

    useEffect(() => {
        if (overlayState !== 'listening' && overlayState !== 'text-input') return;
        window.loopAPI.getUserSettings()
            .then((settings) => {
                if (!settings) return;
                setCaptureMode(settings.captureContext.mode);
                setCustomPlatform(settings.captureContext.customPlatform || '');
            })
            .catch(() => { /* ignore */ });
    }, [overlayState]);

    const startRecording = useCallback(async () => {
        // Immediate feedback
        setOverlayState('listening');
        isRecordingRequestRef.current = true;

        try {
            const stream = await navigator.mediaDevices.getUserMedia({
                audio: {
                    echoCancellation: true,
                    noiseSuppression: true,
                    sampleRate: 16000,
                },
            });

            // Check if user released the key while we were initializing
            if (!isRecordingRequestRef.current) {
                stream.getTracks().forEach(t => t.stop());
                setOverlayState('idle');
                window.loopAPI.hideOverlay();
                return;
            }

            streamRef.current = stream;

            const audioContext = new AudioContext();
            const source = audioContext.createMediaStreamSource(stream);
            const analyser = audioContext.createAnalyser();
            analyser.fftSize = 128;
            analyser.smoothingTimeConstant = 0.75;
            source.connect(analyser);
            analyserRef.current = analyser;

            const mediaRecorder = new MediaRecorder(stream, {
                mimeType: 'audio/webm;codecs=opus',
            });
            audioChunksRef.current = [];

            mediaRecorder.ondataavailable = (event) => {
                if (event.data.size > 0) audioChunksRef.current.push(event.data);
            };

            mediaRecorder.start(100);
            mediaRecorderRef.current = mediaRecorder;
            recordingStartRef.current = Date.now();

        } catch (error) {
            console.error('[Loop] Failed to start recording:', error);
            setOverlayState('idle');
            window.loopAPI.hideOverlay();
        }
    }, [setOverlayState]);

    const drawWaveform = useCallback(() => {
        if (!analyserRef.current || !canvasRef.current) return;
        const canvas = canvasRef.current;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        const frequencyBins = analyserRef.current.frequencyBinCount;
        const freqData = new Uint8Array(frequencyBins);
        const bars = 24;
        const gap = 2;
        const barWidth = Math.max(2, Math.floor((canvas.width - (bars - 1) * gap) / bars));
        const maxHeight = canvas.height * 0.82;

        const render = () => {
            if (!analyserRef.current) return;
            analyserRef.current.getByteFrequencyData(freqData);

            const avg = freqData.reduce((a, b) => a + b, 0) / freqData.length;
            setAudioLevel(avg / 255);
            waveformTickRef.current += 1;

            ctx.clearRect(0, 0, canvas.width, canvas.height);
            const gradient = ctx.createLinearGradient(0, 0, canvas.width, 0);
            gradient.addColorStop(0, 'rgba(255,255,255,0.45)');
            gradient.addColorStop(0.5, 'rgba(255,255,255,0.92)');
            gradient.addColorStop(1, 'rgba(255,255,255,0.45)');
            ctx.fillStyle = gradient;

            const centerY = canvas.height / 2;
            const sampleStep = Math.max(1, Math.floor(freqData.length / bars));

            for (let i = 0; i < bars; i++) {
                const value = freqData[Math.min(freqData.length - 1, i * sampleStep)] || 0;
                const baselinePulse = (Math.sin((waveformTickRef.current / 7) + i * 0.65) + 1) * 0.5; // subtle idle movement
                const level = (value / 255);
                const blended = (level * 0.82) + (baselinePulse * 0.18);
                const height = Math.max(4, blended * maxHeight);
                const x = i * (barWidth + gap);
                roundRect(ctx, x, centerY - height / 2, barWidth, height, barWidth / 2);
            }

            animFrameRef.current = requestAnimationFrame(render);
        };
        render();
    }, [setAudioLevel]);

    function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
        if (w < 2 * r) r = w / 2;
        if (h < 2 * r) r = h / 2;
        ctx.beginPath();
        ctx.moveTo(x + r, y);
        ctx.arcTo(x + w, y, x + w, y + h, r);
        ctx.arcTo(x + w, y + h, x, y + h, r);
        ctx.arcTo(x, y + h, x, y, r);
        ctx.arcTo(x, y, x + w, y, r);
        ctx.closePath();
        ctx.fill();
    }

    const stopRecording = useCallback(async () => {
        isRecordingRequestRef.current = false;

        if (!mediaRecorderRef.current) {
            // Recording hasn't started yet (or already stopped), but flag is now false.
            // startRecording will see flag is false and abort.
            // We should ensure UI is reset if we didn't start.
            if (overlayState === 'listening' || overlayState === 'processing') {
                setOverlayState('idle');
                window.loopAPI.hideOverlay();
            }
            return;
        }

        setOverlayState('processing');
        cancelAnimationFrame(animFrameRef.current);
        setAudioLevel(0);

        return new Promise<void>((resolve) => {
            const recorder = mediaRecorderRef.current!;
            let finalized = false;

            const finalizeOverlay = () => {
                if (finalized) return;
                finalized = true;
                setOverlayState('saved');
                setTimeout(() => {
                    setOverlayState('idle');
                    window.loopAPI.hideOverlay();
                }, 1000);
                resolve();
            };

            const stopGuard = setTimeout(() => {
                if (!finalized) {
                    console.warn('[Loop] Recorder stop timeout, forcing overlay reset');
                    streamRef.current?.getTracks().forEach((track) => track.stop());
                    streamRef.current = null;
                    analyserRef.current = null;
                    mediaRecorderRef.current = null;
                    finalizeOverlay();
                }
            }, 2000);

            const wrappedFinalize = () => {
                clearTimeout(stopGuard);
                finalizeOverlay();
            };

            recorder.onstop = async () => {
                const audioBlob = new Blob(audioChunksRef.current, { type: 'audio/webm;codecs=opus' });
                streamRef.current?.getTracks().forEach((track) => track.stop());
                streamRef.current = null;
                analyserRef.current = null;
                mediaRecorderRef.current = null;

                const recordingDuration = Date.now() - recordingStartRef.current;

                if (audioBlob.size > 2000 && recordingDuration > 500) {
                    window.loopAPI.captureContext().then(async (context) => {
                        try {
                            const screenshotPath = await window.loopAPI.captureScreenshot();
                            const audioBuffer = await audioBlob.arrayBuffer();
                            const transcript = await window.loopAPI.transcribeAudio(audioBuffer);

                            if (transcript?.trim().length > 0) {
                                const resolvedContext = resolveContextForCapture(context);
                                await window.loopAPI.ingestCapture({
                                    transcript,
                                    appName: resolvedContext.appName,
                                    windowTitle: resolvedContext.windowTitle,
                                    url: resolvedContext.url,
                                    domain: resolvedContext.domain,
                                    screenshotPath,
                                    timestamp: resolvedContext.timestamp,
                                });
                            }
                        } catch (error) {
                            console.error('[Loop] Capture failed:', error);
                        }
                    });
                }

                wrappedFinalize();
            };

            try {
                recorder.stop();
            } catch (error) {
                console.error('[Loop] Recorder stop failed:', error);
                clearTimeout(stopGuard);
                wrappedFinalize();
            }
        });
    }, [setOverlayState, setAudioLevel, overlayState, resolveContextForCapture]);

    useEffect(() => {
        if (overlayState === 'listening') {
            drawWaveform();
        }
        return () => cancelAnimationFrame(animFrameRef.current);
    }, [overlayState, drawWaveform]);

    const textContextRef = useRef<any>(null);

    useEffect(() => {
        const unsubStart = window.loopAPI.onCaptureStart(() => startRecording());
        const unsubStop = window.loopAPI.onCaptureStop(() => stopRecording());
        const unsubText = window.loopAPI.onTextInput((context: any) => {
            textContextRef.current = context;
            setOverlayState('text-input');
            setAudioLevel(0);
        });
        return () => { unsubStart(); unsubStop(); unsubText(); };
    }, [startRecording, stopRecording, setOverlayState, setAudioLevel]);

    const handleTextSubmit = useCallback(async (text: string) => {
        if (!text.trim()) return;
        setOverlayState('processing');

        try {
            // Use the context captured BEFORE the overlay opened
            const context = textContextRef.current || await window.loopAPI.captureContext();
            const screenshotPath = await window.loopAPI.captureScreenshot();
            const resolvedContext = resolveContextForCapture(context);

            await window.loopAPI.ingestCapture({
                transcript: text,
                appName: resolvedContext.appName,
                windowTitle: resolvedContext.windowTitle,
                url: resolvedContext.url,
                domain: resolvedContext.domain,
                screenshotPath,
                timestamp: resolvedContext.timestamp,
            });

            setOverlayState('saved');
            setTimeout(() => {
                setOverlayState('idle');
                window.loopAPI.hideOverlay();
            }, 1000);
        } catch (error) {
            console.error('[Loop] Text ingest failed:', error);
            setOverlayState('idle');
            window.loopAPI.hideOverlay();
        }
    }, [resolveContextForCapture, setOverlayState]);

    if (overlayState === 'idle') return null;

    // Droplet animation logic
    // saved -> width shrinks to circle, then scales down
    const isSaved = overlayState === 'saved';
    const isTextInput = overlayState === 'text-input';

    return (
        <div className="flex items-center justify-center w-full h-full">
            <style>{`
                @keyframes droplet-exit {
                    0% { width: 140px; transform: scale(1); opacity: 1; filter: blur(0px); }
                    50% { width: 48px; transform: scale(1); opacity: 1; filter: blur(0px); }
                    80% { width: 48px; transform: scale(0.9); opacity: 0.8; filter: blur(1px); }
                    100% { width: 48px; transform: scale(0); opacity: 0; filter: blur(8px); }
                }
                .animate-droplet {
                    animation: droplet-exit 1.4s cubic-bezier(0.2, 0.8, 0.2, 1) forwards;
                }
                .slide-up {
                     animation: slideUp 0.6s cubic-bezier(0.16, 1, 0.3, 1) forwards;
                }
                @keyframes slideUp {
                    from { transform: translateY(40px); opacity: 0; filter: blur(4px); }
                    to { transform: translateY(0); opacity: 1; filter: blur(0px); }
                }
            `}</style>

            {isTextInput ? (
                <div
                    className="slide-up relative flex flex-col w-[420px] bg-[#FDFCF8] rounded-2xl shadow-2xl border border-stone-200/50 overflow-hidden"
                >
                    <div className="flex items-center px-4 pt-3 pb-2 gap-2 border-b border-stone-200/70">
                        <button
                            onClick={() => setCaptureMode('current')}
                            className={`px-2.5 py-1 rounded-md text-xs font-semibold ${captureMode === 'current' ? 'bg-stone-900 text-white' : 'bg-stone-100 text-stone-600'}`}
                        >
                            Current app
                        </button>
                        <button
                            onClick={() => setCaptureMode('custom')}
                            className={`px-2.5 py-1 rounded-md text-xs font-semibold ${captureMode === 'custom' ? 'bg-stone-900 text-white' : 'bg-stone-100 text-stone-600'}`}
                        >
                            Choose app
                        </button>
                        <button
                            onClick={() => setCaptureMode('none')}
                            className={`px-2.5 py-1 rounded-md text-xs font-semibold ${captureMode === 'none' ? 'bg-stone-900 text-white' : 'bg-stone-100 text-stone-600'}`}
                        >
                            No platform
                        </button>
                    </div>
                    {captureMode === 'custom' && (
                        <div className="px-4 pt-2">
                            <input
                                value={customPlatform}
                                onChange={(e) => setCustomPlatform(e.target.value)}
                                placeholder="Platform name (e.g. VS Code, Figma)"
                                className="w-full rounded-lg border border-stone-200 px-3 py-2 text-sm outline-none focus:border-stone-400"
                            />
                        </div>
                    )}
                    <div className="flex items-center h-[52px] px-4 pb-2">
                        <div className="pl-1 pr-3 text-stone-400">
                            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                <path d="M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7" strokeLinecap="round" strokeLinejoin="round" />
                                <path d="M18.5 2.5a2.121 2.121 0 013 3L12 15l-4 1 1-4 9.5-9.5z" strokeLinecap="round" strokeLinejoin="round" />
                            </svg>
                        </div>
                        <input
                            autoFocus
                            type="text"
                            placeholder="Type to capture context..."
                            className="flex-1 bg-transparent border-none outline-none text-[#1c1917] placeholder:text-stone-400 text-[15px] font-medium font-sans h-full"
                            onKeyDown={(e) => {
                                if (e.key === 'Enter') handleTextSubmit(e.currentTarget.value);
                                if (e.key === 'Escape') {
                                    setOverlayState('idle');
                                    window.loopAPI.hideOverlay();
                                }
                            }}
                        />
                    </div>
                </div>
            ) : (
                <div
                    className={`
                        relative flex items-center gap-4 px-0 bg-[#0a0a0a] 
                        rounded-full border border-white/10 shadow-2xl overflow-hidden
                        ${isSaved ? 'animate-droplet justify-center' : 'slide-up px-6'}
                    `}
                    style={{
                        height: '48px',
                        width: isSaved ? undefined : 'auto', // CSS animation handles width when saved
                        minWidth: isSaved ? 0 : '140px',
                        transition: 'all 0.4s cubic-bezier(0.16, 1, 0.3, 1)'
                    }}
                >
                    {/* Status Indicator */}
                    <div className={`flex items-center justify-center w-6 h-6 ${isSaved ? '' : ''}`}>
                        {overlayState === 'processing' && (
                            <div className="w-3 h-3 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                        )}
                        {overlayState === 'saved' && (
                            <svg className="w-5 h-5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
                                <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                            </svg>
                        )}
                    </div>

                    {/* Content */}
                    {!isSaved && (
                        <div className="flex items-center justify-center h-8">
                            {overlayState === 'listening' ? (
                                <canvas ref={canvasRef} width={180} height={28} className="opacity-95" />
                            ) : (
                                <span className="text-white text-sm font-medium tracking-wide whitespace-nowrap">
                                    Thinking...
                                </span>
                            )}
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}

export default Overlay;
