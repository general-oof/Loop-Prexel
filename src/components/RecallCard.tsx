import { useState, useEffect } from 'react';
import type { ResurfaceData } from '../types/electron';

function timeAgo(dateStr: string): string {
    const now = Date.now();
    const then = new Date(dateStr).getTime();
    const diff = now - then;
    const mins = Math.floor(diff / 60000);
    if (mins < 1) return 'Just now';
    if (mins < 60) return `${mins}m ago`;
    const hours = Math.floor(mins / 60);
    if (hours < 24) return `${hours}h ago`;
    const days = Math.floor(hours / 24);
    return `${days}d ago`;
}

function RecallCard() {
    const [data, setData] = useState<ResurfaceData | null>(null);
    const [isVisible, setIsVisible] = useState(false);
    const [isLeaving, setIsLeaving] = useState(false);
    const [mounted, setMounted] = useState(false);

    useEffect(() => {
        const handler = (resurfaceData: ResurfaceData) => {
            setData(resurfaceData);
            setIsVisible(true);
            setIsLeaving(false);
            setMounted(false);
            requestAnimationFrame(() => {
                requestAnimationFrame(() => setMounted(true));
            });
        };

        window.loopAPI.onResurfaceShow(handler);
        return () => { };
    }, []);

    const dismiss = (action: 'used' | 'later' | 'deleted') => {
        if (!data) return;
        setIsLeaving(true);
        setTimeout(() => {
            window.loopAPI.resurfaceAction(action, data.loopId);
            setIsVisible(false);
            setIsLeaving(false);
            setMounted(false);
            setData(null);
        }, 350);
    };

    useEffect(() => {
        if (!isVisible || isLeaving) return;
        const handler = (e: KeyboardEvent) => {
            if (e.key === 'Enter') dismiss('used');
            if (e.key === 'Escape') dismiss('later');
        };
        window.addEventListener('keydown', handler);
        return () => window.removeEventListener('keydown', handler);
    });

    if (!isVisible || !data) return null;

    const cleanTitle = data.windowTitle
        .replace(/ - Brave$/, '')
        .replace(/ - Google Chrome$/, '')
        .replace(/ - Visual Studio Code$/, '')
        .replace(/ — Mozilla Firefox$/, '');

    return (
        <>
            <style>{recallCSS}</style>
            <div className={`recall-wrapper ${mounted ? 'recall-enter' : ''} ${isLeaving ? 'recall-leave' : ''}`}>
                <div className="recall-card">
                    {/* Header: Context */}
                    <div className="recall-header">
                        <div className="recall-icon-box">
                            <span className="recall-icon">✨</span>
                        </div>
                        <div className="recall-meta">
                            <div className="recall-app">{cleanTitle || data.appName}</div>
                            <div className="recall-time">{timeAgo(data.createdAt)}</div>
                        </div>
                    </div>

                    {/* Content */}
                    <div className="recall-body">
                        <p className="recall-text">
                            "{data.transcript}"
                        </p>
                    </div>

                    {/* Actions */}
                    <div className="recall-actions">
                        <button className="recall-btn-main" onClick={() => dismiss('used')}>
                            Use Context
                            <span className="recall-kbd">↵</span>
                        </button>
                        <button className="recall-btn-sub" onClick={() => dismiss('later')}>
                            Dismiss
                            <span className="recall-kbd">ESC</span>
                        </button>
                    </div>
                </div>
            </div>
        </>
    );
}

const recallCSS = `
    .recall-wrapper {
        display: flex;
        align-items: flex-end;
        justify-content: flex-end;
        width: 100%;
        height: 100%;
        padding: 24px;
        font-family: 'Manrope', sans-serif;
    }
    
    .recall-card {
        background: #FDFCF8;
        border: 1px solid #e7e5e4;
        border-radius: 20px;
        padding: 20px;
        width: 340px;
        box-shadow: 
            0 20px 40px -4px rgba(0,0,0,0.1), 
            0 8px 16px -4px rgba(0,0,0,0.05);
        opacity: 0;
        transform: translateY(20px) scale(0.95);
        transition: all 0.4s cubic-bezier(0.2, 0.8, 0.2, 1);
        display: flex;
        flex-direction: column;
        gap: 16px;
    }

    .recall-enter .recall-card {
        opacity: 1;
        transform: translateY(0) scale(1);
    }
    .recall-leave .recall-card {
        opacity: 0;
        transform: translateY(10px) scale(0.98);
        transition-duration: 0.25s;
    }

    .recall-header {
        display: flex;
        align-items: center;
        gap: 12px;
        margin-bottom: 4px;
    }
    .recall-meta {
        flex: 1;
        overflow: hidden;
    }
    .recall-app {
        font-size: 13px;
        font-weight: 600;
        color: #1c1917;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
        letter-spacing: -0.01em;
    }
    .recall-time {
        font-size: 11px;
        color: #a8a29e;
        font-weight: 500;
    }

    .recall-text {
        font-family: 'Manrope', sans-serif;
        font-size: 14px;
        line-height: 1.6;
        color: #44403c;
        margin: 0;
        font-weight: 400;
    }

    .recall-actions {
        display: flex;
        gap: 10px;
        margin-top: 8px;
    }
    
    .recall-btn-main, .recall-btn-sub {
        flex: 1;
        border: none;
        padding: 8px 0;
        font-size: 12px;
        font-weight: 600;
        border-radius: 10px;
        cursor: pointer;
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 6px;
        transition: all 0.2s;
        font-family: 'Manrope', sans-serif;
    }

    .recall-btn-main {
        background: #1c1917;
        color: #fafaf9;
        box-shadow: 0 4px 6px -2px rgba(28, 25, 23, 0.1);
    }
    .recall-btn-main:hover {
        background: #292524;
        transform: translateY(-1px);
    }

    .recall-btn-sub {
        background: #f5f5f4;
        color: #57534e;
    }
    .recall-btn-sub:hover {
        background: #e7e5e4;
        color: #292524;
    }

    .recall-kbd {
        font-size: 9px;
        padding: 2px 4px;
        background: rgba(255,255,255,0.2);
        border-radius: 4px;
        text-transform: uppercase;
        letter-spacing: 0.5px;
    }
    .recall-btn-sub .recall-kbd {
        background: rgba(0,0,0,0.05);
    }
`;

export default RecallCard;
