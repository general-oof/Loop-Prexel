import { useEffect, useState } from 'react';
import type { UserSettings } from '../types/electron';
import LoopLogo from './LoopLogo';

const isMac = /Mac|Darwin/i.test(navigator.userAgent);

const DEFAULT_HINTS: UserSettings['hotkeys'] =
    isMac
        ? {
            capture: { keys: [3676, 3640], holdMs: 250 },
            dashboard: { keys: [57, 3640] },
        }
        : {
            capture: { keys: [3612, 3640], holdMs: 250 },
            dashboard: { keys: [57, 3640] },
        };

const KEY_LABELS: Record<number, string> = {
    29: 'Left Ctrl',
    3612: 'Right Ctrl',
    56: 'Left Alt',
    3640: 'Right Alt',
    3613: 'Right Alt',
    3675: 'Left Cmd',
    3676: 'Right Cmd',
    57: 'Space',
};

function formatHotkeyKeys(keys: number[]) {
    return [...keys]
        .sort((a, b) => a - b)
        .map((key) => KEY_LABELS[key] || `Key ${key}`);
}

function Onboarding() {
    const [isExiting, setIsExiting] = useState(false);
    const [hotkeys, setHotkeys] = useState<UserSettings['hotkeys']>(DEFAULT_HINTS);

    useEffect(() => {
        window.loopAPI.getUserSettings()
            .then((settings) => {
                if (!settings?.hotkeys) return;
                setHotkeys(settings.hotkeys);
            })
            .catch(() => {
                setHotkeys(DEFAULT_HINTS);
            });
    }, []);

    const handleDismiss = () => {
        setIsExiting(true);
        setTimeout(() => {
            window.loopAPI.completeOnboarding();
        }, 400);
    };

    return (
        <div className={`
            flex items-center justify-center w-full h-full bg-transparent
            transition-all duration-400 ease-out
            ${isExiting ? 'opacity-0 scale-95' : 'opacity-100 scale-100'}
        `}>
            {/* Font styles */}
            <style>{`
                .font-serif { font-family: 'Playfair Display', serif; }
                .font-sans { font-family: 'Manrope', sans-serif; }
            `}</style>

            <div className={`
                relative flex flex-col items-center text-center
                px-10 py-12
                rounded-3xl
                bg-[#FDFCF8]
                shadow-[0_20px_50px_-12px_rgba(0,0,0,0.1)]
                border border-stone-100
                max-w-[440px]
                animate-slide-up
            `}>
                {/* Logo / Icon */}
                <div className="mb-6 relative">
                    <div className="w-14 h-14 rounded-2xl bg-stone-900/5 flex items-center justify-center shadow-lg shadow-stone-200">
                        <LoopLogo size={54} />
                    </div>
                </div>

                {/* Title */}
                <h1 className="text-[#1c1917] text-3xl font-serif font-medium tracking-tight mb-3">
                    Your second brain,<br />
                    <span className="italic text-stone-500">simplified.</span>
                </h1>

                {/* Subtitle */}
                <p className="text-[#57534e] text-[15px] font-sans leading-relaxed mb-8 max-w-[320px]">
                    Loop runs quietly in the background. Capture thoughts instantly without breaking your flow.
                </p>

                {/* Keyboard Hints */}
                <div className="flex flex-col gap-3 w-full mb-10">
                    <div className="flex items-center justify-between px-4 py-3 bg-white rounded-xl border border-stone-100 shadow-sm">
                        <span className="text-sm text-[#44403c] font-medium font-sans">Capture</span>
                        <div className="flex gap-1.5">
                            {formatHotkeyKeys(hotkeys.capture.keys).map((label, index, arr) => (
                                <div key={`${label}-${index}`} className="flex items-center gap-1.5">
                                    <kbd className="px-2 py-1 bg-stone-100 rounded-md text-xs font-bold text-stone-600 font-sans border border-stone-200">{label}</kbd>
                                    {index < arr.length - 1 && <span className="text-stone-300">+</span>}
                                </div>
                            ))}
                        </div>
                    </div>

                    <div className="flex items-center justify-between px-4 py-3 bg-white rounded-xl border border-stone-100 shadow-sm">
                        <span className="text-sm text-[#44403c] font-medium font-sans">Dashboard</span>
                        <div className="flex gap-1.5">
                            {formatHotkeyKeys(hotkeys.dashboard.keys).map((label, index, arr) => (
                                <div key={`${label}-${index}`} className="flex items-center gap-1.5">
                                    <kbd className="px-2 py-1 bg-stone-100 rounded-md text-xs font-bold text-stone-600 font-sans border border-stone-200">{label}</kbd>
                                    {index < arr.length - 1 && <span className="text-stone-300">+</span>}
                                </div>
                            ))}
                        </div>
                    </div>
                </div>

                {/* CTA Button */}
                <button
                    onClick={handleDismiss}
                    className={`
                        w-full py-3.5
                        rounded-xl
                        bg-[#1c1917]
                        hover:bg-stone-800
                        text-[#fafaf9] font-medium text-[15px] font-sans
                        tracking-wide
                        transition-all duration-300
                        shadow-lg shadow-stone-200
                        active:scale-[0.98]
                    `}
                >
                    Get Started
                </button>

                {/* Subtle footer note */}
                <p className="text-stone-400 text-[12px] font-sans mt-5">
                    Runs in system tray • <span className="underline decoration-stone-200 underline-offset-2">Settings</span>
                </p>
            </div>
        </div>
    );
}

export default Onboarding;
