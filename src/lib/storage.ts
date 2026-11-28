import { AppNotification, Assignment, NotificationSettings, VaultSnapshot } from '../types/assignment';

const DB_NAME = 'CampusVaultDB';
const DB_VERSION = 1;
const STORE_KV = 'vault_kv';
const LS_FALLBACK_KEY = 'campusvault_snapshot_v1';

export const DEFAULT_COURSES = [
  '情報工学概論',
  'アルゴリズムとデータ構造',
  '線形代数学II',
  '英語アカデミックライティング',
  'ソフトウェア設計論',
];

export const DEFAULT_SETTINGS: NotificationSettings = {
  pushEnabled: true,
  notifyOnComplete: true,
  notifyOnIncomplete: true,
  incompleteCheckIntervalMinutes: 180,
  defaultReminderMinutes: [1440, 180, 60, 15],
  soundEnabled: true,
  lastIncompleteDigestAt: null,
  lmsSync: {
    icsUrl: '',
    autoSyncOnLoad: true,
    excludeStartEvents: true,
    presetTimeOverride: 'keep',
    lastSyncedAt: null,
  },
};

function createSeedAssignments(): Assignment[] {
  const now = Date.now();
  const min = 60 * 1000;
  const hour = 60 * min;
  const day = 24 * hour;

  return [
    {
      id: 'asg-seed-1',
      title: '第6回 グラフ探索アルゴリズム実装レポート',
      course: 'アルゴリズムとデータ構造',
      description: 'ダイクストラ法とA*探索の計算量比較および実行時間グラフをPDFで提出。',
      submissionTarget: '大学LMS (Moodle) · PDF提出',
      dueAt: new Date(now + 48 * min).toISOString(),
      status: 'pending',
      priority: 'high',
      reminderMinutes: [1440, 180, 60, 15],
      sentReminderThresholds: [1440, 180],
      createdAt: new Date(now - 3 * day).toISOString(),
      updatedAt: new Date(now - 2 * hour).toISOString(),
      completedAt: null,
    },
    {
      id: 'asg-seed-2',
      title: '固有値分解と主成分分析 演習問題セット #4',
      course: '線形代数学II',
      description: '問1〜問5の手書き答案をスキャンして単一PDFにまとめる。',
      submissionTarget: 'Google Classroom · 課題フォルダ',
      dueAt: new Date(now + 5 * hour).toISOString(),
      status: 'pending',
      priority: 'high',
      reminderMinutes: [1440, 180, 60, 15],
      sentReminderThresholds: [1440],
      createdAt: new Date(now - 4 * day).toISOString(),
      updatedAt: new Date(now - 6 * hour).toISOString(),
      completedAt: null,
    },
    {
      id: 'asg-seed-3',
      title: 'Abstract Draft & Peer Review Sheet',
      course: '英語アカデミックライティング',
      description: '研究テーマ要旨（250 words以内）のドラフト提出とペアレビュー記入。',
      submissionTarget: 'Teams 課題タブ · Word形式',
      dueAt: new Date(now - 2 * hour).toISOString(),
      status: 'pending',
      priority: 'high',
      reminderMinutes: [1440, 180, 60, 15],
      sentReminderThresholds: [1440, 180, 60, 15],
      createdAt: new Date(now - 5 * day).toISOString(),
      updatedAt: new Date(now - 1 * day).toISOString(),
      completedAt: null,
    },
    {
      id: 'asg-seed-4',
      title: 'オブジェクト指向設計 クラス図・シーケンス図提出',
      course: 'ソフトウェア設計論',
      description: '図書館貸出システムのユースケースに対するPlantUML図と設計意図解説。',
      submissionTarget: 'GitHub Classroom · mainブランチ',
      dueAt: new Date(now + 2 * day + 4 * hour).toISOString(),
      status: 'pending',
      priority: 'medium',
      reminderMinutes: [1440, 180, 60],
      sentReminderThresholds: [],
      createdAt: new Date(now - 2 * day).toISOString(),
      updatedAt: new Date(now - 12 * hour).toISOString(),
      completedAt: null,
    },
    {
      id: 'asg-seed-5',
      title: 'コンピュータアーキテクチャ 小テスト振り返り',
      course: '情報工学概論',
      description: 'パイプラインハザードとキャッシュヒット率の計算まとめノート提出。',
      submissionTarget: '大学LMS (Moodle) · オンライン入力',
      dueAt: new Date(now - 1 * day).toISOString(),
      status: 'completed',
      priority: 'low',
      reminderMinutes: [1440, 60],
      sentReminderThresholds: [1440, 60],
      createdAt: new Date(now - 7 * day).toISOString(),
      updatedAt: new Date(now - 20 * hour).toISOString(),
      completedAt: new Date(now - 20 * hour).toISOString(),
    },
  ];
}

function createSeedNotifications(): AppNotification[] {
  const now = Date.now();
  const min = 60 * 1000;
  return [
    {
      id: 'notif-seed-1',
      kind: 'incomplete',
      title: '課題未完了通知',
      message: '「Abstract Draft & Peer Review Sheet」が提出期限を過ぎています（未完了）。',
      assignmentId: 'asg-seed-3',
      assignmentTitle: 'Abstract Draft & Peer Review Sheet',
      course: '英語アカデミックライティング',
      createdAt: new Date(now - 35 * min).toISOString(),
      read: false,
      pushedToOS: false,
    },
    {
      id: 'notif-seed-2',
      kind: 'deadline',
      title: '期限間近リマインダー（1時間前）',
      message: '「第6回 グラフ探索アルゴリズム実装レポート」の提出期限が迫っています。',
      assignmentId: 'asg-seed-1',
      assignmentTitle: '第6回 グラフ探索アルゴリズム実装レポート',
      course: 'アルゴリズムとデータ構造',
      createdAt: new Date(now - 12 * min).toISOString(),
      read: false,
      pushedToOS: false,
    },
    {
      id: 'notif-seed-3',
      kind: 'completed',
      title: '課題完了通知',
      message: '「コンピュータアーキテクチャ 小テスト振り返り」を完了として記録しました。',
      assignmentId: 'asg-seed-5',
      assignmentTitle: 'コンピュータアーキテクチャ 小テスト振り返り',
      course: '情報工学概論',
      createdAt: new Date(now - 20 * 60 * min).toISOString(),
      read: true,
      pushedToOS: false,
    },
  ];
}

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_KV)) {
        db.createObjectStore(STORE_KV);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Failed to open IndexedDB'));
  });
}

async function idbGet<T>(key: string): Promise<T | null> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_KV, 'readonly');
    const store = tx.objectStore(STORE_KV);
    const req = store.get(key);
    req.onsuccess = () => resolve((req.result as T | undefined) ?? null);
    req.onerror = () => reject(req.error);
  });
}

async function idbSet<T>(key: string, value: T): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_KV, 'readwrite');
    const store = tx.objectStore(STORE_KV);
    const req = store.put(value, key);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

export function createInitialSnapshot(): VaultSnapshot {
  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    assignments: createSeedAssignments(),
    notifications: createSeedNotifications(),
    settings: { ...DEFAULT_SETTINGS },
    courses: [...DEFAULT_COURSES],
  };
}

export async function loadVaultSnapshot(): Promise<VaultSnapshot> {
  try {
    const stored = await idbGet<VaultSnapshot>('snapshot');
    if (stored && Array.isArray(stored.assignments)) {
      return {
        version: stored.version ?? 1,
        exportedAt: stored.exportedAt ?? new Date().toISOString(),
        assignments: stored.assignments,
        notifications: Array.isArray(stored.notifications) ? stored.notifications : [],
        settings: {
          ...DEFAULT_SETTINGS,
          ...(stored.settings || {}),
          lmsSync: {
            ...DEFAULT_SETTINGS.lmsSync,
            ...(stored.settings?.lmsSync || {}),
          },
        },
        courses: Array.isArray(stored.courses) && stored.courses.length > 0 ? stored.courses : [...DEFAULT_COURSES],
      };
    }
  } catch {
    // Fallback to localStorage below
  }

  try {
    const raw = localStorage.getItem(LS_FALLBACK_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as VaultSnapshot;
      if (parsed && Array.isArray(parsed.assignments)) {
        return {
          version: parsed.version ?? 1,
          exportedAt: parsed.exportedAt ?? new Date().toISOString(),
          assignments: parsed.assignments,
          notifications: Array.isArray(parsed.notifications) ? parsed.notifications : [],
          settings: {
            ...DEFAULT_SETTINGS,
            ...(parsed.settings || {}),
            lmsSync: {
              ...DEFAULT_SETTINGS.lmsSync,
              ...(parsed.settings?.lmsSync || {}),
            },
          },
          courses: Array.isArray(parsed.courses) && parsed.courses.length > 0 ? parsed.courses : [...DEFAULT_COURSES],
        };
      }
    }
  } catch {
    // Ignore parse error and create initial seed
  }

  const initial = createInitialSnapshot();
  await saveVaultSnapshot(initial);
  return initial;
}

export async function saveVaultSnapshot(snapshot: VaultSnapshot): Promise<void> {
  const payload: VaultSnapshot = {
    ...snapshot,
    exportedAt: new Date().toISOString(),
  };

  try {
    localStorage.setItem(LS_FALLBACK_KEY, JSON.stringify(payload));
  } catch {
    // Ignore quota errors on fallback mirror
  }

  try {
    await idbSet('snapshot', payload);
  } catch {
    // Fallback already written to localStorage
  }
}

export function validateImportedSnapshot(raw: unknown): VaultSnapshot | null {
  if (!raw || typeof raw !== 'object') return null;
  const candidate = raw as Partial<VaultSnapshot>;
  if (!Array.isArray(candidate.assignments)) return null;

  const validAssignments: Assignment[] = candidate.assignments
    .filter((item): item is Assignment => {
      return (
        Boolean(item) &&
        typeof item.id === 'string' &&
        typeof item.title === 'string' &&
        typeof item.course === 'string' &&
        typeof item.dueAt === 'string'
      );
    })
    .map((item) => ({
      id: item.id,
      title: item.title.slice(0, 200),
      course: item.course.slice(0, 100),
      description: typeof item.description === 'string' ? item.description.slice(0, 2000) : '',
      submissionTarget: typeof item.submissionTarget === 'string' ? item.submissionTarget.slice(0, 200) : '',
      dueAt: item.dueAt,
      status: item.status === 'completed' ? 'completed' : 'pending',
      priority: item.priority === 'high' || item.priority === 'low' ? item.priority : 'medium',
      reminderMinutes: Array.isArray(item.reminderMinutes)
        ? item.reminderMinutes.filter((n) => typeof n === 'number')
        : [1440, 180, 60, 15],
      sentReminderThresholds: Array.isArray(item.sentReminderThresholds)
        ? item.sentReminderThresholds.filter((n) => typeof n === 'number')
        : [],
      createdAt: typeof item.createdAt === 'string' ? item.createdAt : new Date().toISOString(),
      updatedAt: typeof item.updatedAt === 'string' ? item.updatedAt : new Date().toISOString(),
      completedAt: typeof item.completedAt === 'string' ? item.completedAt : null,
    }));

  const validNotifications: AppNotification[] = Array.isArray(candidate.notifications)
    ? candidate.notifications.filter(
        (n): n is AppNotification =>
          Boolean(n) && typeof n.id === 'string' && typeof n.title === 'string' && typeof n.message === 'string'
      )
    : [];

  const mergedCourses = Array.from(
    new Set([
      ...(Array.isArray(candidate.courses) ? candidate.courses.filter((c) => typeof c === 'string') : []),
      ...validAssignments.map((a) => a.course).filter(Boolean),
    ])
  );

  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    assignments: validAssignments,
    notifications: validNotifications,
    settings: {
      ...DEFAULT_SETTINGS,
      ...(candidate.settings || {}),
      lmsSync: {
        ...DEFAULT_SETTINGS.lmsSync,
        ...(candidate.settings?.lmsSync || {}),
      },
    },
    courses: mergedCourses.length > 0 ? mergedCourses : [...DEFAULT_COURSES],
  };
}

export function calculateSnapshotBytes(snapshot: VaultSnapshot): number {
  try {
    return new Blob([JSON.stringify(snapshot)]).size;
  } catch {
    return JSON.stringify(snapshot).length;
  }
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
