import { useState, useEffect, useCallback, useRef } from 'react';
import type { LoopItem } from '../types/electron';

type FilterTab = 'active' | 'archived' | 'all';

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

function getAppIcon(appName: string): string {
    const icons: Record<string, string> = {
        'Brave Browser': '🌐',
        'Google Chrome': '🌐',
        'Mozilla Firefox': '🌐',
        'Microsoft Edge': '🌐',
        'Visual Studio Code': '⚡',
        'Antigravity': '🛸',
        'Electron': '⚛️',
        'Windows Explorer': '📁',
    };
    return icons[appName] || '💭';
}

function Dashboard() {
    const [loops, setLoops] = useState<LoopItem[]>([]);
    const [filter, setFilter] = useState<FilterTab>('active');
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [selectedIndex, setSelectedIndex] = useState(0);
    const listRef = useRef<HTMLDivElement>(null);

    const filtered = loops.filter((l) => {
        if (filter === 'active') return l.status === 'active';
        if (filter === 'archived') return l.status === 'archived';
        return l.status !== 'deleted';
    });

    const loadLoops = useCallback(async () => {
        if (!window.loopAPI) {
            setError("Loop API not found");
            setIsLoading(false);
            return;
        }
        try {
            const data = await window.loopAPI.getLoops();
            setLoops(data || []);
            setError(null);
        } catch (err: any) {
            console.error('Failed to load loops:', err);
            setError(err.message || 'Failed to load');
        } finally {
            setIsLoading(false);
        }
    }, []);

    useEffect(() => {
        loadLoops();
        if (window.loopAPI) {
            const unsub = window.loopAPI.onDashboardRefresh(() => loadLoops());
            return unsub;
        }
    }, [loadLoops]);

    // Keyboard shortcuts
    useEffect(() => {
        const handler = (e: KeyboardEvent) => {
            if (e.key === 'Escape') window.loopAPI?.hideDashboard();
            if (e.key === '1') setFilter('active');
            if (e.key === '2') setFilter('archived');
            if (e.key === '3') setFilter('all');

            if (e.key === 'ArrowDown') {
                e.preventDefault();
                setSelectedIndex(prev => Math.min(prev + 1, filtered.length - 1));
            }
            if (e.key === 'ArrowUp') {
                e.preventDefault();
                setSelectedIndex(prev => Math.max(prev - 1, 0));
            }

            if (filtered.length > 0) {
                const selected = filtered[selectedIndex];
                if (e.key === 'Enter' && selected) {
                    if (selected.status === 'active') window.loopAPI?.dashboardArchive(selected.id);
                }
                if ((e.key === 'Delete' || e.key === 'Backspace') && selected) {
                    window.loopAPI?.dashboardDelete(selected.id);
                }
            }
        };
        window.addEventListener('keydown', handler);
        return () => window.removeEventListener('keydown', handler);
    }, [filtered, selectedIndex]);

    // Reset selection on filter change
    useEffect(() => {
        setSelectedIndex(0);
    }, [filter]);

    // Scroll selected into view
    useEffect(() => {
        if (listRef.current && filtered.length > 0) {
            const el = listRef.current.children[selectedIndex] as HTMLElement;
            if (el) {
                el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
            }
        }
    }, [selectedIndex, filtered]);

    const activeCount = loops.filter((l) => l.status === 'active').length;

    if (error) {
        return (
            <div className="dash-container flex items-center justify-center p-8 bg-[#FDFCF8]">
                <div className="text-center">
                    <h2 className="text-xl font-serif text-red-600 mb-2">Connection Error</h2>
                    <p className="text-stone-500 mb-4">{error}</p>
                    <button
                        onClick={() => window.location.reload()}
                        className="px-4 py-2 bg-stone-900 text-white rounded-lg hover:bg-stone-800 transition-colors"
                    >
                        Reload
                    </button>
                </div>
            </div>
        );
    }

    return (
        <div className="dash-container animate-fade-in">
            <style>{animationCSS}</style>

            {/* Header */}
            <div className="dash-header">
                <div className="flex items-center justify-between w-full mb-6">
                    <div>
                        <h1 className="text-3xl font-serif font-medium text-[#1c1917] tracking-tight">Loop</h1>
                        <p className="text-[13px] text-[#57534e] mt-1 font-sans font-medium">
                            {activeCount} active capture{activeCount !== 1 ? 's' : ''}
                        </p>
                    </div>
                </div>

                {/* Tabs */}
                <div className="flex gap-1 border-b border-stone-200/60 pb-0">
                    {(['active', 'archived', 'all'] as FilterTab[]).map((tab) => (
                        <button
                            key={tab}
                            onClick={() => setFilter(tab)}
                            className={`
                                relative px-4 py-2 text-[13px] font-sans font-medium transition-all duration-300
                                ${filter === tab
                                    ? 'text-[#1c1917]'
                                    : 'text-[#a8a29e] hover:text-[#57534e]'}
                            `}
                        >
                            {tab.charAt(0).toUpperCase() + tab.slice(1)}
                            {filter === tab && (
                                <div className="absolute bottom-0 left-0 right-0 h-[2px] bg-[#1c1917] rounded-t-full" />
                            )}
                        </button>
                    ))}
                </div>
            </div>

            {/* List */}
            <div className="dash-list flex-1 overflow-y-auto px-6 py-2 space-y-3" ref={listRef}>
                {isLoading ? (
                    <div className="flex items-center justify-center h-40">
                        <div className="w-5 h-5 border-2 border-stone-200 border-t-stone-800 rounded-full animate-spin" />
                    </div>
                ) : filtered.length === 0 ? (
                    <div className="flex flex-col items-center justify-center h-64 text-center">
                        <div className="w-12 h-12 bg-stone-50 rounded-full flex items-center justify-center mb-4 text-xl border border-stone-100">
                            {filter === 'active' ? '✨' : '🗃️'}
                        </div>
                        <p className="text-[#1c1917] font-serif text-lg mb-1">
                            {filter === 'active' ? 'All caught up' : 'No archives yet'}
                        </p>
                        {filter === 'active' && (
                            <p className="text-stone-400 text-xs font-sans">
                                Press <span className="bg-stone-100 px-1.5 py-0.5 rounded text-stone-600 font-medium">RAlt + Space</span> to capture
                            </p>
                        )}
                    </div>
                ) : (
                    filtered.map((loop, idx) => (
                        <LoopCard
                            key={loop.id}
                            loop={loop}
                            idx={idx}
                            isSelected={selectedIndex === idx}
                            onArchive={() => window.loopAPI?.dashboardArchive(loop.id)}
                            onDelete={() => window.loopAPI?.dashboardDelete(loop.id)}
                            onSelect={() => setSelectedIndex(idx)}
                        />
                    ))
                )}
            </div>

            {/* Footer */}
            <div className="px-6 py-3 border-t border-stone-200/50 bg-[#FDFCF8]/95 backdrop-blur-sm">
                <div className="flex items-center justify-center gap-6 text-[10px] text-stone-300 font-sans font-semibold uppercase tracking-wider">
                    <span className="flex items-center gap-1.5"><kbd className="font-sans bg-stone-100 px-1 rounded text-stone-500">↑↓</kbd> NAVIGATE</span>
                    <span className="flex items-center gap-1.5"><kbd className="font-sans bg-stone-100 px-1 rounded text-stone-500">↵</kbd> DONE</span>
                    <span className="flex items-center gap-1.5"><kbd className="font-sans bg-stone-100 px-1 rounded text-stone-500">DEL</kbd> DELETE</span>
                </div>
            </div>
        </div>
    );
}

function LoopCard({
    loop,
    idx,
    isSelected,
    onArchive,
    onDelete,
    onSelect,
}: {
    loop: LoopItem;
    idx: number;
    isSelected: boolean;
    onArchive: () => void;
    onDelete: () => void;
    onSelect: () => void;
}) {
    const cleanTitle = loop.window_title
        .replace(/ - Brave$/, '')
        .replace(/ - Google Chrome$/, '')
        .replace(/ - Visual Studio Code$/, '')
        .replace(/ — Mozilla Firefox$/, '');

    return (
        <div
            className={`
                group relative p-4 rounded-xl transition-all duration-200 ease-out border
                ${isSelected
                    ? 'bg-white border-stone-300 shadow-md scale-[1.01] z-10'
                    : 'bg-white border-transparent shadow-sm hover:border-stone-200 hover:shadow-md'}
                font-sans
            `}
            onMouseEnter={onSelect}
        >
            {/* Context Header */}
            <div className="flex items-center gap-2 mb-2.5">
                <div className="flex items-center gap-1.5 bg-stone-50 px-2 py-1 rounded-md border border-stone-100">
                    <span className="text-[10px] font-bold text-stone-600 uppercase tracking-wide max-w-[120px] truncate">
                        {loop.app_name}
                    </span>
                </div>
                <span className="text-[11px] text-stone-400 font-medium truncate flex-1" title={loop.window_title}>
                    {cleanTitle}
                </span>
                <span className="text-[10px] text-stone-300 font-medium shrink-0">
                    {timeAgo(loop.created_at)}
                </span>
            </div>

            {/* Transcript */}
            <p className="text-[14px] leading-relaxed text-[#44403c] mb-1 line-clamp-3 font-medium">
                {loop.transcript}
            </p>

            {loop.status === 'archived' && (
                <div className="mt-2">
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-stone-50 text-stone-400 text-[10px] uppercase tracking-wide font-bold rounded">
                        Archived
                    </span>
                </div>
            )}

            {/* Actions (visible on hover/select) */}
            <div className={`
                absolute right-4 bottom-4 flex gap-2 transition-all duration-200
                ${isSelected || loop.status === 'active' ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-2 pointer-events-none group-hover:opacity-100 group-hover:translate-y-0'}
            `}>
                <button
                    onClick={(e) => { e.stopPropagation(); onArchive(); }}
                    className="flex items-center gap-1.5 px-3 py-1.5 bg-[#1c1917] text-[#fafaf9] text-xs font-semibold rounded-lg hover:bg-stone-800 shadow-sm transition-colors"
                >
                    Resolve
                </button>
                <button
                    onClick={(e) => { e.stopPropagation(); onDelete(); }}
                    className="p-1.5 text-stone-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors"
                >
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <path d="M3 6h18M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6m3 0V4a2 2 0 012-2h4a2 2 0 012 2v2" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                </button>
            </div>
        </div>
    );
}

const animationCSS = `
    .font-serif { font-family: 'Playfair Display', serif; }
    .font-sans { font-family: 'Manrope', sans-serif; }
    @keyframes fadeIn {
        from { opacity: 0; transform: scale(0.99); filter: blur(2px); }
        to { opacity: 1; transform: scale(1); filter: blur(0); }
    }
    .animate-fade-in {
        animation: fadeIn 0.4s cubic-bezier(0.2, 0.8, 0.2, 1) forwards;
    }
    .dash-container {
        width: 100%;
        height: 100vh;
        background: #FDFCF8;
        display: flex;
        flex-direction: column;
        overflow: hidden;
    }
    .dash-header {
        padding: 24px 24px 0;
        -webkit-app-region: drag;
    }
    /* Scrollbar */
    .dash-list::-webkit-scrollbar { width: 4px; }
    .dash-list::-webkit-scrollbar-track { background: transparent; }
    .dash-list::-webkit-scrollbar-thumb { background: #e7e5e4; border-radius: 4px; }
    .dash-list::-webkit-scrollbar-thumb:hover { background: #d6d3d1; }
`;

export default Dashboard;
