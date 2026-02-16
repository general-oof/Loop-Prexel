import { useEffect, useRef, useCallback, useState } from 'react';
import { useAppStore } from '../store/appStore';

function Overlay() {
    const { overlayState, setOverlayState, setAudioLevel } = useAppStore();
    const mediaRecorderRef = useRef<MediaRecorder | null>(null);
    const audioChunksRef = useRef<Blob[]>([]);
    const analyserRef = useRef<AnalyserNode | null>(null);
    const streamRef = useRef<MediaStream | null>(null);
    const recordingStartRef = useRef<number>(0);
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const animFrameRef = useRef<number>(0);

    const isRecordingRequestRef = useRef<boolean>(false);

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
            analyser.fftSize = 64;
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

        const bufferLength = analyserRef.current.frequencyBinCount;
        const dataArray = new Uint8Array(bufferLength);
        const bars = 20;
        const barWidth = 3;
        const gap = 2;
        const maxHeight = 20;

        const render = () => {
            if (!analyserRef.current) return;
            analyserRef.current.getByteFrequencyData(dataArray);

            const avg = dataArray.reduce((a, b) => a + b, 0) / dataArray.length;
            setAudioLevel(avg / 255);

            ctx.clearRect(0, 0, canvas.width, canvas.height);
            ctx.fillStyle = '#ffffff'; // Monochrome white

            const centerX = canvas.width / 2;
            const centerY = canvas.height / 2;

            for (let i = 0; i < bars; i++) {
                const value = dataArray[i + 1] || 0;
                const height = Math.max(3, (value / 255) * maxHeight);

                // Mirror from center
                const xRight = centerX + (i * (barWidth + gap));
                roundRect(ctx, xRight, centerY - height / 2, barWidth, height, barWidth / 2);

                if (i > 0) {
                    const xLeft = centerX - (i * (barWidth + gap)) - barWidth;
                    roundRect(ctx, xLeft, centerY - height / 2, barWidth, height, barWidth / 2);
                }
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
            if (overlayState === 'listening') { // If stuck in listening state but no recorder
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
            recorder.onstop = async () => {
                const audioBlob = new Blob(audioChunksRef.current, { type: 'audio/webm;codecs=opus' });
                streamRef.current?.getTracks().forEach((track) => track.stop());
                streamRef.current = null;
                analyserRef.current = null;
                mediaRecorderRef.current = null; // Clear ref logic

                const recordingDuration = Date.now() - recordingStartRef.current;

                if (audioBlob.size > 2000 && recordingDuration > 500) {
                    // Start processing in background
                    window.loopAPI.captureContext().then(async (context) => {
                        try {
                            const screenshotPath = await window.loopAPI.captureScreenshot();
                            const audioBuffer = await audioBlob.arrayBuffer();
                            const transcript = await window.loopAPI.transcribeAudio(audioBuffer);

                            if (transcript?.trim().length > 0) {
                                await window.loopAPI.ingestCapture({
                                    transcript,
                                    appName: context.appName,
                                    windowTitle: context.windowTitle,
                                    url: context.url,
                                    domain: context.domain,
                                    screenshotPath,
                                    timestamp: context.timestamp,
                                });
                            }
                        } catch (error) {
                            console.error('[Loop] Capture failed:', error);
                        }
                    });
                }

                // Show "saved" state (droplet animation start)
                setOverlayState('saved');

                // Hide after animation ensures
                setTimeout(() => {
                    setOverlayState('idle');
                    window.loopAPI.hideOverlay();
                }, 1000); // Wait for exit animation

                resolve();
            };
            recorder.stop();
        });
    }, [setOverlayState, setAudioLevel, overlayState]);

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

    const handleTextSubmit = async (text: string) => {
        if (!text.trim()) return;
        setOverlayState('processing');

        try {
            // Use the context captured BEFORE the overlay opened
            const context = textContextRef.current || await window.loopAPI.captureContext();
            const screenshotPath = await window.loopAPI.captureScreenshot();

            await window.loopAPI.ingestCapture({
                transcript: text,
                appName: context.appName,
                windowTitle: context.windowTitle,
                url: context.url,
                domain: context.domain,
                screenshotPath,
                timestamp: context.timestamp,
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
    };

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
                    className="slide-up relative flex items-center w-[360px] bg-[#FDFCF8] rounded-full shadow-2xl border border-stone-200/50 overflow-hidden"
                    style={{ height: '52px' }}
                >
                    <div className="pl-5 pr-3 text-stone-400">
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
                    {/* Status Indicator (No red dot, just minimal) */}
                    <div className={`flex items-center justify-center w-6 h-6 ${isSaved ? '' : ''}`}>
                        {overlayState === 'listening' && (
                            // Just a small white pulse or nothing? User said "remove red dot"
                            // Maybe just the waveform is enough? 
                            // I'll add a subtle white dot
                            <div className="w-1.5 h-1.5 bg-white rounded-full animate-pulse" />
                        )}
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
                        <div className="flex items-center justify-center h-6">
                            {overlayState === 'listening' ? (
                                <canvas ref={canvasRef} width={80} height={20} className="opacity-90" />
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
