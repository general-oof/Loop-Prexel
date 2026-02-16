/** @type {import('tailwindcss').Config} */
export default {
    content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
    theme: {
        extend: {
            fontFamily: {
                sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
            },
            colors: {
                loop: {
                    bg: 'rgba(15, 15, 20, 0.92)',
                    surface: 'rgba(30, 30, 40, 0.95)',
                    accent: '#6C8EEF',
                    'accent-glow': 'rgba(108, 142, 239, 0.25)',
                    text: '#E8E8ED',
                    'text-sub': '#8A8A9A',
                    success: '#4ADE80',
                    'success-glow': 'rgba(74, 222, 128, 0.25)',
                },
            },
            animation: {
                'pulse-gentle': 'pulse-gentle 2s ease-in-out infinite',
                'fade-in': 'fade-in 200ms ease-out',
                'fade-out': 'fade-out 400ms ease-out forwards',
                'slide-up': 'slide-up 300ms cubic-bezier(0.16, 1, 0.3, 1)',
                'waveform': 'waveform 0.6s ease-in-out infinite alternate',
            },
            keyframes: {
                'pulse-gentle': {
                    '0%, 100%': { opacity: '0.6', transform: 'scale(1)' },
                    '50%': { opacity: '1', transform: 'scale(1.05)' },
                },
                'fade-in': {
                    '0%': { opacity: '0', transform: 'translateY(8px)' },
                    '100%': { opacity: '1', transform: 'translateY(0)' },
                },
                'fade-out': {
                    '0%': { opacity: '1', transform: 'translateY(0)' },
                    '100%': { opacity: '0', transform: 'translateY(8px)' },
                },
                'slide-up': {
                    '0%': { opacity: '0', transform: 'translateY(20px)' },
                    '100%': { opacity: '1', transform: 'translateY(0)' },
                },
                'waveform': {
                    '0%': { height: '4px' },
                    '100%': { height: '20px' },
                },
            },
        },
    },
    plugins: [],
};
