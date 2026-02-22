export type ReminderMode = 'never' | 'daily' | 'every2days';
export type ReminderBasis = 'clock' | 'uptime';

export interface ReminderSettings {
  mode: ReminderMode;
  basis: ReminderBasis;
  time: string; // HH:mm local time, used when basis=clock
  lastTriggeredAt: string | null;
}

export interface HotkeyBinding {
  keys: number[];
  holdMs?: number;
}

export interface HotkeySettings {
  capture: HotkeyBinding;
  dashboard: HotkeyBinding;
}

export interface CooldownSettings {
  afterCaptureMs: number;
  afterDismissMs: number;
  afterShownMs: number;
}

export type CaptureContextMode = 'current' | 'custom' | 'none';

export interface CaptureContextSettings {
  mode: CaptureContextMode;
  customPlatform: string;
}

export interface UserSettings {
  reminder: ReminderSettings;
  hotkeys: HotkeySettings;
  cooldowns: CooldownSettings;
  captureContext: CaptureContextSettings;
}
