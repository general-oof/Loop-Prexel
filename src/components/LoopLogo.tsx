interface LoopLogoProps {
    size?: number;
    className?: string;
}

function LoopLogo({ size = 52, className = '' }: LoopLogoProps) {
    return (
        <svg
            width={size}
            height={size}
            viewBox="0 0 64 64"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            className={className}
            aria-label="Loop logo"
        >
            <defs>
                <linearGradient id="loopGradient" x1="8" y1="8" x2="56" y2="56" gradientUnits="userSpaceOnUse">
                    <stop offset="0" stopColor="#111827" />
                    <stop offset="1" stopColor="#334155" />
                </linearGradient>
                <linearGradient id="ringGradient" x1="14" y1="12" x2="48" y2="50" gradientUnits="userSpaceOnUse">
                    <stop offset="0" stopColor="#F8FAFC" stopOpacity="0.95" />
                    <stop offset="1" stopColor="#CBD5E1" stopOpacity="0.9" />
                </linearGradient>
            </defs>

            <rect x="4" y="4" width="56" height="56" rx="18" fill="url(#loopGradient)" />
            <path
                d="M32 16C22.6112 16 15 23.6112 15 33C15 42.3888 22.6112 50 32 50C40.4289 50 47.4228 43.8638 48.7636 35.8099"
                stroke="url(#ringGradient)"
                strokeWidth="6"
                strokeLinecap="round"
            />
            <path
                d="M42 20L50 20L50 28"
                stroke="url(#ringGradient)"
                strokeWidth="6"
                strokeLinecap="round"
                strokeLinejoin="round"
            />
            <circle cx="25" cy="33" r="3.2" fill="#E2E8F0" fillOpacity="0.92" />
            <circle cx="34" cy="33" r="3.2" fill="#E2E8F0" fillOpacity="0.92" />
            <circle cx="43" cy="33" r="3.2" fill="#E2E8F0" fillOpacity="0.92" />
        </svg>
    );
}

export default LoopLogo;
