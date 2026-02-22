import { useState } from 'react';

function Onboarding() {
    const [isExiting, setIsExiting] = useState(false);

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
                    <div className="w-14 h-14 rounded-2xl bg-stone-900 flex items-center justify-center shadow-lg shadow-stone-200">
                        <svg className="w-6 h-6 text-[#FDFCF8]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                            <path strokeLinecap="round" strokeLinejoin="round" d="M12 21a9.004 9.004 0 008.716-6.747M12 21a9.004 9.004 0 01-8.716-6.747M12 21c2.485 0 4.5-4.03 4.5-9S14.485 3 12 3m0 18c-2.485 0-4.5-4.03-4.5-9S9.515 3 12 3m0 0a8.997 8.997 0 017.843 4.582M12 3a8.997 8.997 0 00-7.843 4.582m15.686 0A11.953 11.953 0 0112 10.5c-2.998 0-5.74-1.1-7.843-2.918m15.686 0A8.959 8.959 0 0121 12c0 .778-.099 1.533-.284 2.253m0 0A17.919 17.919 0 0112 16.5c-3.162 0-6.133-.815-8.716-2.247m0 0A9.015 9.015 0 013 12c0-1.605.42-3.113 1.157-4.418" />
                        </svg>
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
                            <kbd className="px-2 py-1 bg-stone-100 rounded-md text-xs font-bold text-stone-600 font-sans border border-stone-200">RCtrl</kbd>
                            <span className="text-stone-300">+</span>
                            <kbd className="px-2 py-1 bg-stone-100 rounded-md text-xs font-bold text-stone-600 font-sans border border-stone-200">RAlt</kbd>
                        </div>
                    </div>

                    <div className="flex items-center justify-between px-4 py-3 bg-white rounded-xl border border-stone-100 shadow-sm">
                        <span className="text-sm text-[#44403c] font-medium font-sans">Dashboard</span>
                        <div className="flex gap-1.5">
                            <kbd className="px-2 py-1 bg-stone-100 rounded-md text-xs font-bold text-stone-600 font-sans border border-stone-200">RAlt</kbd>
                            <span className="text-stone-300">+</span>
                            <kbd className="px-2 py-1 bg-stone-100 rounded-md text-xs font-bold text-stone-600 font-sans border border-stone-200">Space</kbd>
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
