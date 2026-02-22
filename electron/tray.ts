import { Tray, Menu, app, nativeImage } from 'electron';
import path from 'path';

let tray: Tray | null = null;
let showDashboardFn: (() => void) | null = null;

export function setupTray(onShowDashboard?: () => void) {
    showDashboardFn = onShowDashboard || null;

    const iconPath = path.join(__dirname, '../assets/tray-icon.png');

    try {
        tray = new Tray(nativeImage.createFromPath(iconPath));
    } catch {
        tray = new Tray(createDefaultIcon());
    }

    tray.setToolTip('Loop — Capture your thoughts');
    updateTrayMenu(0);

    // Click tray icon → open dashboard
    tray.on('click', () => {
        showDashboardFn?.();
    });
}

export function updateTrayMenu(activeCount: number) {
    if (!tray) return;

    const statusLabel = activeCount > 0
        ? `${activeCount} active capture${activeCount > 1 ? 's' : ''}`
        : 'No active captures';

    const contextMenu = Menu.buildFromTemplate([
        {
            label: statusLabel,
            enabled: false,
        },
        { type: 'separator' },
        {
            label: 'Open Dashboard',
            click: () => {
                showDashboardFn?.();
            },
        },
        { type: 'separator' },
        {
            label: 'Quit Loop',
            click: () => {
                app.quit();
            },
        },
    ]);

    tray.setContextMenu(contextMenu);
}

function createDefaultIcon(): Electron.NativeImage {
    const size = 16;
    const buf = Buffer.alloc(size * size * 4);

    for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
            const idx = (y * size + x) * 4;
            const cx = 8;
            const cy = 8;
            const dist = Math.sqrt((x - cx) ** 2 + (y - cy) ** 2);

            // Outer ring
            if (dist >= 4 && dist <= 6) {
                buf[idx] = 255;
                buf[idx + 1] = 255;
                buf[idx + 2] = 255;
                buf[idx + 3] = 235;
                continue;
            }

            // Open notch to suggest "loop"
            if (x >= 10 && y <= 5) {
                buf[idx + 3] = 0;
                continue;
            }

            // Three signal dots
            const d1 = Math.sqrt((x - 5) ** 2 + (y - 8) ** 2);
            const d2 = Math.sqrt((x - 8) ** 2 + (y - 8) ** 2);
            const d3 = Math.sqrt((x - 11) ** 2 + (y - 8) ** 2);
            if (d1 <= 1 || d2 <= 1 || d3 <= 1) {
                buf[idx] = 255;
                buf[idx + 1] = 255;
                buf[idx + 2] = 255;
                buf[idx + 3] = 230;
            } else {
                buf[idx + 3] = 0;
            }
        }
    }

    return nativeImage.createFromBuffer(buf, { width: size, height: size });
}

export { tray };
