import { Assignment, NotificationKind } from '../types/assignment';

export type BrowserPermissionState = NotificationPermission | 'unsupported';

let swRegistration: ServiceWorkerRegistration | null = null;

export async function registerServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
    return null;
  }
  try {
    const reg = await navigator.serviceWorker.register('/sw.js', { scope: '/' });
    swRegistration = reg;
    return reg;
  } catch {
    return null;
  }
}

export function getBrowserNotificationPermission(): BrowserPermissionState {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return Notification.permission;
}

export async function requestBrowserNotificationPermission(): Promise<BrowserPermissionState> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  try {
    const permission = await Notification.requestPermission();
    return permission;
  } catch {
    return Notification.permission;
  }
}

export async function dispatchOSNotification(params: {
  title: string;
  body: string;
  tag: string;
  assignmentId?: string;
  kind: NotificationKind;
}): Promise<boolean> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return false;
  }
  if (Notification.permission !== 'granted') {
    return false;
  }

  try {
    const reg = swRegistration || (await navigator.serviceWorker?.getRegistration?.('/'));
    if (reg) {
      if (reg.active) {
        reg.active.postMessage({
          type: 'SHOW_NOTIFICATION',
          ...params,
        });
        return true;
      }
      await reg.showNotification(params.title, {
        body: params.body,
        icon: '/pwa-192x192.png',
        badge: '/pwa-192x192.png',
        tag: params.tag,
        data: { assignmentId: params.assignmentId, kind: params.kind, url: '/' },
      });
      return true;
    }
  } catch {
    // Fall back to standard Notification API below
  }

  try {
    new Notification(params.title, {
      body: params.body,
      icon: '/pwa-192x192.png',
      tag: params.tag,
    });
    return true;
  } catch {
    return false;
  }
}

export function playNotificationChime(kind: NotificationKind): void {
  if (typeof window === 'undefined') return;
  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return;

  try {
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);

    if (kind === 'completed') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(587.33, now);
      osc.frequency.setValueAtTime(880, now + 0.08);
      gain.gain.setValueAtTime(0.06, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
      osc.start(now);
      osc.stop(now + 0.26);
    } else if (kind === 'deadline') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(784, now);
      osc.frequency.setValueAtTime(987.77, now + 0.1);
      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
      osc.start(now);
      osc.stop(now + 0.36);
    } else {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(440, now);
      gain.gain.setValueAtTime(0.05, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
      osc.start(now);
      osc.stop(now + 0.22);
    }
  } catch {
    // Audio playback may be blocked prior to user gesture
  }
}

export const REMINDER_PRESETS: { minutes: number; label: string }[] = [
  { minutes: 2880, label: '48時間前' },
  { minutes: 1440, label: '24時間前' },
  { minutes: 360, label: '6時間前' },
  { minutes: 180, label: '3時間前' },
  { minutes: 60, label: '1時間前' },
  { minutes: 15, label: '15分前' },
];

export function formatThresholdLabel(minutes: number): string {
  if (minutes <= 0) return '期限超過';
  if (minutes < 60) return `${minutes}分前`;
  if (minutes % 1440 === 0) return `${minutes / 1440}日前`;
  return `${Math.round(minutes / 60)}時間前`;
}

export function isAssignmentOverdue(assignment: Assignment, nowMs = Date.now()): boolean {
  if (assignment.status === 'completed') return false;
  return new Date(assignment.dueAt).getTime() < nowMs;
}

export function isAssignmentUrgent(assignment: Assignment, nowMs = Date.now()): boolean {
  if (assignment.status === 'completed') return false;
  const diff = new Date(assignment.dueAt).getTime() - nowMs;
  return diff >= 0 && diff <= 24 * 60 * 60 * 1000;
}

export function formatDeadlineJapanese(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '日時未定';
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  const hours = String(d.getHours()).padStart(2, '0');
  const mins = String(d.getMinutes()).padStart(2, '0');
  const weekdays = ['日', '月', '火', '水', '木', '金', '土'];
  return `${month}/${day}(${weekdays[d.getDay()]}) ${hours}:${mins}`;
}

export function formatRelativeCountdown(iso: string, status: Assignment['status'], nowMs = Date.now()): string {
  if (status === 'completed') return '提出済み';
  const target = new Date(iso).getTime();
  if (Number.isNaN(target)) return '—';
  const diffMs = target - nowMs;
  const absMs = Math.abs(diffMs);

  const totalMinutes = Math.floor(absMs / 60000);
  const days = Math.floor(totalMinutes / (60 * 24));
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60);
  const mins = totalMinutes % 60;

  let span = '';
  if (days > 0) {
    span = `${days}日${hours}時間`;
  } else if (hours > 0) {
    span = `${hours}時間${mins}分`;
  } else {
    span = `${Math.max(1, mins)}分`;
  }

  return diffMs < 0 ? `${span} 超過` : `残り ${span}`;
}
