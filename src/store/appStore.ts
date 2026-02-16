import { create } from 'zustand';

export type OverlayState = 'idle' | 'listening' | 'processing' | 'saved' | 'text-input';

interface AppStore {
    // Overlay state
    overlayState: OverlayState;
    setOverlayState: (state: OverlayState) => void;

    // Recording
    isRecording: boolean;
    setIsRecording: (recording: boolean) => void;

    // Transcript
    transcript: string;
    setTranscript: (text: string) => void;

    // Audio levels (for waveform visualization)
    audioLevel: number;
    setAudioLevel: (level: number) => void;
}

export const useAppStore = create<AppStore>((set) => ({
    overlayState: 'idle',
    setOverlayState: (state) => set({ overlayState: state }),

    isRecording: false,
    setIsRecording: (recording) => set({ isRecording: recording }),

    transcript: '',
    setTranscript: (text) => set({ transcript: text }),

    audioLevel: 0,
    setAudioLevel: (level) => set({ audioLevel: level }),
}));
