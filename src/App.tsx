import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowUpDown,
  Bell,
  BellRing,
  CalendarClock,
  Check,
  CheckCircle2,
  Clock,
  FolderOpen,
  Inbox,
  Menu,
  MessageSquare,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Settings,
  Smartphone,
  Trash2,
  X,
} from 'lucide-react';
import {
  ActiveView,
  AppNotification,
  Assignment,
  AssignmentPriority,
  LmsSyncConfig,
  NotificationKind,
  NotificationSettings,
  ParsedLmsEvent,
  SortKey,
  StatusFilter,
  VaultSnapshot,
} from './types/assignment';
import {
  calculateSnapshotBytes,
  createInitialSnapshot,
  DEFAULT_COURSES,
  DEFAULT_SETTINGS,
  formatBytes,
  loadVaultSnapshot,
  saveVaultSnapshot,
  validateImportedSnapshot,
} from './lib/storage';
import {
  BrowserPermissionState,
  dispatchOSNotification,
  formatDeadlineJapanese,
  formatRelativeCountdown,
  formatThresholdLabel,
  getBrowserNotificationPermission,
  isAssignmentOverdue,
  isAssignmentUrgent,
  playNotificationChime,
  registerServiceWorker,
  requestBrowserNotificationPermission,
} from './lib/notifications';
import { usePWAInstall } from './hooks/usePWAInstall';
import { AssignmentModal } from './components/AssignmentModal';
import { ToastStack } from './components/ToastStack';
import { NotificationCenter } from './components/NotificationCenter';
import { TimelineView } from './components/TimelineView';
import { SettingsView } from './components/SettingsView';
import { ChatAssistantView } from './components/ChatAssistantView';
import { LmsSyncModal } from './components/LmsSyncModal';

const PRIORITY_WEIGHT: Record<AssignmentPriority, number> = {
  high: 3,
  medium: 2,
  low: 1,
};

const PRIORITY_BADGE: Record<
  AssignmentPriority,
  { label: string; className: string }
> = {
  high: {
    label: '高',
    className: 'border-red-200 bg-red-50 text-red-700',
  },
  medium: {
    label: '中',
    className: 'border-amber-200 bg-amber-50 text-amber-700',
  },
  low: {
    label: '低',
    className: 'border-sky-200 bg-sky-50 text-sky-700',
  },
};

export default function App() {
  const [isLoaded, setIsLoaded] = useState(false);
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [settings, setSettings] = useState<NotificationSettings>(DEFAULT_SETTINGS);
  const [courses, setCourses] = useState<string[]>(DEFAULT_COURSES);

  const [activeView, setActiveView] = useState<ActiveView>('storage');
  const [selectedCourse, setSelectedCourse] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortKey, setSortKey] = useState<SortKey>('dueAt');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingAssignment, setEditingAssignment] = useState<Assignment | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [showIOSInstallTip, setShowIOSInstallTip] = useState(false);

  const [toasts, setToasts] = useState<AppNotification[]>([]);
  const [permissionState, setPermissionState] = useState<BrowserPermissionState>(() =>
    getBrowserNotificationPermission()
  );
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [highlightedId, setHighlightedId] = useState<string | null>(null);
  const [lmsModalOpen, setLmsModalOpen] = useState(false);
  const [isSyncingLms, setIsSyncingLms] = useState(false);

  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();

  const stateRef = useRef({ assignments, notifications, settings, courses });
  stateRef.current = { assignments, notifications, settings, courses };
  const autoSyncedRef = useRef(false);

  // Initial load from IndexedDB / localStorage & Service Worker registration
  useEffect(() => {
    let active = true;
    registerServiceWorker().catch(() => undefined);

    loadVaultSnapshot().then((snapshot) => {
      if (!active) return;
      setAssignments(snapshot.assignments);
      setNotifications(snapshot.notifications);
      setSettings(snapshot.settings);
      setCourses(snapshot.courses);
      setIsLoaded(true);
    });

    return () => {
      active = false;
    };
  }, []);

  // Persist snapshot whenever core data changes
  useEffect(() => {
    if (!isLoaded) return;
    const snapshot: VaultSnapshot = {
      version: 1,
      exportedAt: new Date().toISOString(),
      assignments,
      notifications,
      settings,
      courses,
    };
    saveVaultSnapshot(snapshot);
  }, [isLoaded, assignments, notifications, settings, courses]);

  // Live 15-second clock ticker for deadline countdowns and reminder evaluation
  useEffect(() => {
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 15000);
    return () => window.clearInterval(timer);
  }, []);

  const pushAppNotification = useCallback(
    async (params: {
      kind: NotificationKind;
      title: string;
      message: string;
      assignmentId?: string;
      assignmentTitle?: string;
      course?: string;
      tag?: string;
    }) => {
      const currentSettings = stateRef.current.settings;
      let pushedToOS = false;

      if (currentSettings.pushEnabled) {
        pushedToOS = await dispatchOSNotification({
          title: params.title,
          body: params.message,
          tag: params.tag || `cv-${params.kind}-${params.assignmentId || Date.now()}`,
          assignmentId: params.assignmentId,
          kind: params.kind,
        });
      }

      if (currentSettings.soundEnabled) {
        playNotificationChime(params.kind);
      }

      const record: AppNotification = {
        id: `notif-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        kind: params.kind,
        title: params.title,
        message: params.message,
        assignmentId: params.assignmentId,
        assignmentTitle: params.assignmentTitle,
        course: params.course,
        createdAt: new Date().toISOString(),
        read: false,
        pushedToOS,
      };

      setNotifications((prev) => [record, ...prev].slice(0, 120));
      setToasts((prev) => [record, ...prev].slice(0, 4));

      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== record.id));
      }, 6500);
    },
    []
  );

  // Listen for Service Worker notification action messages (e.g. "完了にする")
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
    const handleMessage = (event: MessageEvent) => {
      const data = event.data;
      if (data?.type === 'COMPLETE_ASSIGNMENT' && typeof data.assignmentId === 'string') {
        const target = stateRef.current.assignments.find((a) => a.id === data.assignmentId);
        if (target && target.status !== 'completed') {
          const nowIso = new Date().toISOString();
          setAssignments((prev) =>
            prev.map((a) =>
              a.id === target.id
                ? { ...a, status: 'completed', completedAt: nowIso, updatedAt: nowIso }
                : a
            )
          );
          if (stateRef.current.settings.notifyOnComplete) {
            pushAppNotification({
              kind: 'completed',
              title: '課題完了通知',
              message: `「${target.title}」を完了として記録しました。`,
              assignmentId: target.id,
              assignmentTitle: target.title,
              course: target.course,
            });
          }
        }
      }
    };

    navigator.serviceWorker.addEventListener('message', handleMessage);
    return () => navigator.serviceWorker.removeEventListener('message', handleMessage);
  }, [pushAppNotification]);

  const importParsedLmsEvents = useCallback(
    (events: ParsedLmsEvent[]): { added: number; updated: number; skipped: number } => {
      const nowIso = new Date().toISOString();
      const nowTime = Date.now();
      const currentAssignments = stateRef.current.assignments;
      const currentCourses = stateRef.current.courses;
      const defaultReminders = stateRef.current.settings.defaultReminderMinutes;

      const byUid = new Map<string, Assignment>();
      for (const a of currentAssignments) {
        if (a.externalUid) {
          byUid.set(a.externalUid, a);
        }
      }

      let added = 0;
      let updated = 0;
      let skipped = 0;
      const nextAssignments = [...currentAssignments];
      const discoveredCourses = new Set<string>(currentCourses);

      for (const ev of events) {
        discoveredCourses.add(ev.course);
        const existing = byUid.get(ev.uid);
        if (existing) {
          const dueChanged = existing.dueAt !== ev.dueAt;
          const contentChanged =
            existing.title !== ev.title ||
            existing.course !== ev.course ||
            existing.description !== ev.description ||
            dueChanged;

          if (contentChanged) {
            const idx = nextAssignments.findIndex((item) => item.id === existing.id);
            if (idx !== -1) {
              nextAssignments[idx] = {
                ...existing,
                title: ev.title,
                course: ev.course,
                description: ev.description,
                dueAt: ev.dueAt,
                updatedAt: nowIso,
                sentReminderThresholds: dueChanged ? [] : existing.sentReminderThresholds,
              };
              updated += 1;
            }
          } else {
            skipped += 1;
          }
        } else {
          const dueMs = new Date(ev.dueAt).getTime();
          const isSoon = dueMs - nowTime <= 48 * 60 * 60 * 1000 && dueMs >= nowTime;
          const newItem: Assignment = {
            id: `asg-lms-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            title: ev.title,
            course: ev.course,
            description: ev.description,
            submissionTarget: 'Moodle LMS',
            dueAt: ev.dueAt,
            status: 'pending',
            priority: isSoon ? 'high' : 'medium',
            reminderMinutes: [...defaultReminders],
            sentReminderThresholds: [],
            createdAt: nowIso,
            updatedAt: nowIso,
            completedAt: null,
            externalUid: ev.uid,
            source: 'moodle',
          };
          nextAssignments.unshift(newItem);
          byUid.set(ev.uid, newItem);
          added += 1;
        }
      }

      setAssignments(nextAssignments);
      setCourses(Array.from(discoveredCourses));
      setSettings((prev) => ({
        ...prev,
        lmsSync: {
          ...prev.lmsSync,
          lastSyncedAt: nowIso,
        },
      }));

      if (added > 0 || updated > 0) {
        pushAppNotification({
          kind: 'system',
          title: 'Moodle LMS同期完了',
          message: `新規 ${added}件を追加、${updated}件の課題情報を更新しました。`,
          tag: `lms-sync-${Date.now()}`,
        });
      }

      return { added, updated, skipped };
    },
    [pushAppNotification]
  );

  const syncMoodleFromUrl = useCallback(
    async (
      overrideConfig?: LmsSyncConfig
    ): Promise<{ added: number; updated: number; skipped: number; error?: string }> => {
      const cfg = overrideConfig || stateRef.current.settings.lmsSync;
      if (!cfg.icsUrl.trim()) {
        return { added: 0, updated: 0, skipped: 0, error: 'カレンダーURLが設定されていません。' };
      }

      setIsSyncingLms(true);
      try {
        const res = await fetch('/api/lms/sync-ics', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            url: cfg.icsUrl.trim(),
            excludeStartEvents: cfg.excludeStartEvents,
            presetTimeOverride: cfg.presetTimeOverride,
          }),
        });
        const data = (await res.json()) as {
          events?: ParsedLmsEvent[];
          error?: string;
        };
        if (!res.ok || !Array.isArray(data.events)) {
          return {
            added: 0,
            updated: 0,
            skipped: 0,
            error: data.error || 'LMSからの同期に失敗しました。',
          };
        }
        return importParsedLmsEvents(data.events);
      } catch (err: unknown) {
        return {
          added: 0,
          updated: 0,
          skipped: 0,
          error: err instanceof Error ? err.message : '通信エラーが発生しました。',
        };
      } finally {
        setIsSyncingLms(false);
      }
    },
    [importParsedLmsEvents]
  );

  // Auto-sync Moodle ICS on app startup when configured
  useEffect(() => {
    if (!isLoaded || autoSyncedRef.current) return;
    if (settings.lmsSync.autoSyncOnLoad && settings.lmsSync.icsUrl.trim()) {
      autoSyncedRef.current = true;
      syncMoodleFromUrl(settings.lmsSync).catch(() => undefined);
    }
  }, [isLoaded, settings.lmsSync, syncMoodleFromUrl]);

  // Automatic deadline reminder & overdue/incomplete check engine
  useEffect(() => {
    if (!isLoaded) return;

    const updatedSentMap = new Map<string, number[]>();
    const pendingAlerts: Array<{
      kind: NotificationKind;
      title: string;
      message: string;
      assignment: Assignment;
      tag: string;
    }> = [];

    for (const asg of assignments) {
      if (asg.status === 'completed') continue;
      const dueTime = new Date(asg.dueAt).getTime();
      if (Number.isNaN(dueTime)) continue;

      const remainingMinutes = (dueTime - nowMs) / 60000;
      const alreadySent = new Set(asg.sentReminderThresholds || []);
      let changed = false;

      if (remainingMinutes < 0) {
        if (!alreadySent.has(-1)) {
          alreadySent.add(-1);
          changed = true;
          if (settings.notifyOnIncomplete) {
            pendingAlerts.push({
              kind: 'incomplete',
              title: '課題未完了通知（期限超過）',
              message: `「${asg.title}」が未完了のまま提出期限を過ぎました。`,
              assignment: asg,
              tag: `overdue-${asg.id}`,
            });
          }
        }
      } else {
        const sortedThresholds = [...asg.reminderMinutes].sort((a, b) => a - b);
        for (const threshold of sortedThresholds) {
          if (remainingMinutes <= threshold && !alreadySent.has(threshold)) {
            alreadySent.add(threshold);
            changed = true;
            const label = formatThresholdLabel(threshold);
            pendingAlerts.push({
              kind: 'deadline',
              title: `期限間近リマインダー（${label}）`,
              message: `「${asg.title}」の提出期限まで${formatRelativeCountdown(
                asg.dueAt,
                asg.status,
                nowMs
              ).replace('残り ', '')}です。`,
              assignment: asg,
              tag: `deadline-${asg.id}-${threshold}`,
            });
            break;
          }
        }
      }

      if (changed) {
        updatedSentMap.set(asg.id, Array.from(alreadySent));
      }
    }

    if (updatedSentMap.size > 0) {
      setAssignments((prev) =>
        prev.map((a) =>
          updatedSentMap.has(a.id)
            ? { ...a, sentReminderThresholds: updatedSentMap.get(a.id)! }
            : a
        )
      );
      for (const alert of pendingAlerts) {
        pushAppNotification({
          kind: alert.kind,
          title: alert.title,
          message: alert.message,
          assignmentId: alert.assignment.id,
          assignmentTitle: alert.assignment.title,
          course: alert.assignment.course,
          tag: alert.tag,
        });
      }
    }

    // Periodic incomplete assignment digest notification
    if (settings.notifyOnIncomplete && settings.incompleteCheckIntervalMinutes > 0) {
      const pendingList = assignments.filter((a) => a.status === 'pending');
      if (pendingList.length > 0) {
        const lastDigest = settings.lastIncompleteDigestAt
          ? Date.parse(settings.lastIncompleteDigestAt)
          : 0;
        const intervalMs = settings.incompleteCheckIntervalMinutes * 60000;
        if (!lastDigest || nowMs - lastDigest >= intervalMs) {
          const overdueCount = pendingList.filter((a) => isAssignmentOverdue(a, nowMs)).length;
          const urgentCount = pendingList.filter((a) => isAssignmentUrgent(a, nowMs)).length;

          setSettings((prev) => ({ ...prev, lastIncompleteDigestAt: new Date(nowMs).toISOString() }));
          pushAppNotification({
            kind: 'incomplete',
            title: '課題未完了通知（定期確認）',
            message: `未完了の課題が${pendingList.length}件あります（期限超過 ${overdueCount}件 · 24時間以内 ${urgentCount}件）。`,
            tag: `incomplete-digest-${Math.floor(nowMs / intervalMs)}`,
          });
        }
      }
    }
  }, [isLoaded, nowMs, assignments, settings, pushAppNotification]);

  const handleRequestPermission = async () => {
    const result = await requestBrowserNotificationPermission();
    setPermissionState(result);
    if (result === 'granted') {
      pushAppNotification({
        kind: 'system',
        title: 'プッシュ通知が有効になりました',
        message: '提出期限のリマインダーや課題完了・未完了通知を受け取れます。',
        tag: 'permission-granted',
      });
    }
  };

  const handleSendTestPush = () => {
    pushAppNotification({
      kind: 'deadline',
      title: 'テスト・プッシュリマインダー',
      message: '通知システムは正常に動作しています。期限前の課題はこのように通知されます。',
      tag: `test-push-${Date.now()}`,
    });
  };

  const handleToggleStatus = (assignment: Assignment) => {
    const nowIso = new Date().toISOString();
    const nextStatus = assignment.status === 'completed' ? 'pending' : 'completed';

    setAssignments((prev) =>
      prev.map((a) =>
        a.id === assignment.id
          ? {
              ...a,
              status: nextStatus,
              completedAt: nextStatus === 'completed' ? nowIso : null,
              updatedAt: nowIso,
            }
          : a
      )
    );

    if (nextStatus === 'completed' && settings.notifyOnComplete) {
      pushAppNotification({
        kind: 'completed',
        title: '課題完了通知',
        message: `「${assignment.title}」を完了として記録しました。`,
        assignmentId: assignment.id,
        assignmentTitle: assignment.title,
        course: assignment.course,
        tag: `complete-${assignment.id}-${Date.now()}`,
      });
    } else if (nextStatus === 'pending' && settings.notifyOnIncomplete) {
      pushAppNotification({
        kind: 'incomplete',
        title: '課題未完了通知',
        message: `「${assignment.title}」が未完了状態に戻されました。`,
        assignmentId: assignment.id,
        assignmentTitle: assignment.title,
        course: assignment.course,
        tag: `incomplete-${assignment.id}-${Date.now()}`,
      });
    }
  };

  const handleSaveAssignment = (payload: {
    id?: string;
    title: string;
    course: string;
    description: string;
    submissionTarget: string;
    dueAt: string;
    priority: AssignmentPriority;
    reminderMinutes: number[];
  }) => {
    const nowIso = new Date().toISOString();
    if (!courses.includes(payload.course)) {
      setCourses((prev) => [...prev, payload.course]);
    }

    if (payload.id) {
      setAssignments((prev) =>
        prev.map((a) =>
          a.id === payload.id
            ? {
                ...a,
                title: payload.title,
                course: payload.course,
                description: payload.description,
                submissionTarget: payload.submissionTarget,
                dueAt: payload.dueAt,
                priority: payload.priority,
                reminderMinutes: payload.reminderMinutes,
                sentReminderThresholds: [],
                updatedAt: nowIso,
              }
            : a
        )
      );
      pushAppNotification({
        kind: 'system',
        title: '課題を更新しました',
        message: `「${payload.title}」の変更内容をストレージに保存しました。`,
        assignmentId: payload.id,
        assignmentTitle: payload.title,
        course: payload.course,
      });
    } else {
      const newId = `asg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const created: Assignment = {
        id: newId,
        title: payload.title,
        course: payload.course,
        description: payload.description,
        submissionTarget: payload.submissionTarget,
        dueAt: payload.dueAt,
        status: 'pending',
        priority: payload.priority,
        reminderMinutes: payload.reminderMinutes,
        sentReminderThresholds: [],
        createdAt: nowIso,
        updatedAt: nowIso,
        completedAt: null,
      };
      setAssignments((prev) => [created, ...prev]);
      pushAppNotification({
        kind: 'system',
        title: '課題をストレージに保存しました',
        message: `「${payload.title}」（${payload.course}）を登録し、期限リマインダーを設定しました。`,
        assignmentId: newId,
        assignmentTitle: payload.title,
        course: payload.course,
      });
    }

    setModalOpen(false);
    setEditingAssignment(null);
  };

  const handleDeleteAssignment = (assignment: Assignment) => {
    setAssignments((prev) => prev.filter((a) => a.id !== assignment.id));
    setSelectedIds((prev) => prev.filter((id) => id !== assignment.id));
    pushAppNotification({
      kind: 'system',
      title: '課題を削除しました',
      message: `「${assignment.title}」をストレージから削除しました。`,
    });
  };

  const handleBulkAction = (action: 'complete' | 'incomplete' | 'delete') => {
    if (selectedIds.length === 0) return;
    const nowIso = new Date().toISOString();
    const idSet = new Set(selectedIds);
    const count = selectedIds.length;

    if (action === 'delete') {
      setAssignments((prev) => prev.filter((a) => !idSet.has(a.id)));
      pushAppNotification({
        kind: 'system',
        title: '一括削除完了',
        message: `${count}件の課題をストレージから削除しました。`,
      });
    } else {
      const targetStatus = action === 'complete' ? 'completed' : 'pending';
      setAssignments((prev) =>
        prev.map((a) =>
          idSet.has(a.id)
            ? {
                ...a,
                status: targetStatus,
                completedAt: targetStatus === 'completed' ? nowIso : null,
                updatedAt: nowIso,
              }
            : a
        )
      );
      if (action === 'complete' && settings.notifyOnComplete) {
        pushAppNotification({
          kind: 'completed',
          title: '課題完了通知（一括）',
          message: `${count}件の課題を完了として記録しました。`,
        });
      } else if (action === 'incomplete' && settings.notifyOnIncomplete) {
        pushAppNotification({
          kind: 'incomplete',
          title: '課題未完了通知（一括）',
          message: `${count}件の課題を未完了に設定しました。`,
        });
      }
    }

    setSelectedIds([]);
  };

  const handleRunManualIncompleteCheck = () => {
    const pendingList = assignments.filter((a) => a.status === 'pending');
    if (pendingList.length === 0) {
      pushAppNotification({
        kind: 'completed',
        title: 'すべての課題が完了しています',
        message: '現在、未完了の課題は0件です。',
      });
      return;
    }
    const overdueCount = pendingList.filter((a) => isAssignmentOverdue(a, nowMs)).length;
    const urgentCount = pendingList.filter((a) => isAssignmentUrgent(a, nowMs)).length;
    pushAppNotification({
      kind: 'incomplete',
      title: '課題未完了通知',
      message: `現在、未完了の課題が${pendingList.length}件あります（期限超過 ${overdueCount}件 · 24時間以内 ${urgentCount}件）。`,
      tag: `manual-incomplete-${Date.now()}`,
    });
  };

  const handleJumpToAssignment = (assignmentId: string) => {
    setActiveView('storage');
    setSelectedCourse('all');
    setStatusFilter('all');
    setSearchQuery('');
    setHighlightedId(assignmentId);
    window.setTimeout(() => {
      setHighlightedId(null);
    }, 3000);
  };

  const handleExportJSON = () => {
    const snapshot: VaultSnapshot = {
      version: 1,
      exportedAt: new Date().toISOString(),
      assignments,
      notifications,
      settings,
      courses,
    };
    const blob = new Blob([JSON.stringify(snapshot, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `campusvault-backup-${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleImportJSON = async (file: File) => {
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const validated = validateImportedSnapshot(parsed);
      if (!validated) {
        pushAppNotification({
          kind: 'incomplete',
          title: 'インポート失敗',
          message: '有効なCampusVaultのバックアップJSONファイルではありません。',
        });
        return;
      }
      setAssignments(validated.assignments);
      setNotifications(validated.notifications);
      setSettings(validated.settings);
      setCourses(validated.courses);
      pushAppNotification({
        kind: 'system',
        title: 'バックアップを復元しました',
        message: `${validated.assignments.length}件の課題データをストレージへ読み込みました。`,
      });
    } catch {
      pushAppNotification({
        kind: 'incomplete',
        title: 'インポートエラー',
        message: 'ファイルの読み込み中にエラーが発生しました。',
      });
    }
  };

  const handleResetVault = () => {
    const fresh = createInitialSnapshot();
    setAssignments(fresh.assignments);
    setNotifications(fresh.notifications);
    setSettings(fresh.settings);
    setCourses(fresh.courses);
    setSelectedIds([]);
    pushAppNotification({
      kind: 'system',
      title: 'ストレージを初期化しました',
      message: '初期サンプルデータを復元しました。',
    });
  };

  // Summary metrics
  const metrics = useMemo(() => {
    const pending = assignments.filter((a) => a.status === 'pending');
    const overdue = pending.filter((a) => isAssignmentOverdue(a, nowMs));
    const urgent = pending.filter((a) => isAssignmentUrgent(a, nowMs));
    const completed = assignments.filter((a) => a.status === 'completed');
    return {
      total: assignments.length,
      pending: pending.length,
      overdue: overdue.length,
      urgent: urgent.length,
      completed: completed.length,
    };
  }, [assignments, nowMs]);

  const unreadNotificationsCount = useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications]
  );

  const storageBytes = useMemo(() => {
    return calculateSnapshotBytes({
      version: 1,
      exportedAt: '',
      assignments,
      notifications,
      settings,
      courses,
    });
  }, [assignments, notifications, settings, courses]);

  // Filtered and sorted assignments for Storage table
  const filteredAssignments = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = assignments.filter((a) => {
      if (selectedCourse !== 'all' && a.course !== selectedCourse) return false;
      if (statusFilter === 'pending' && a.status !== 'pending') return false;
      if (statusFilter === 'completed' && a.status !== 'completed') return false;
      if (statusFilter === 'urgent' && !isAssignmentUrgent(a, nowMs)) return false;
      if (statusFilter === 'overdue' && !isAssignmentOverdue(a, nowMs)) return false;
      if (q) {
        const hay = `${a.title} ${a.course} ${a.submissionTarget} ${a.description}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return list.sort((a, b) => {
      if (sortKey === 'dueAt') {
        if (a.status !== b.status) return a.status === 'pending' ? -1 : 1;
        return new Date(a.dueAt).getTime() - new Date(b.dueAt).getTime();
      }
      if (sortKey === 'updatedAt') {
        return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
      }
      if (sortKey === 'priority') {
        return PRIORITY_WEIGHT[b.priority] - PRIORITY_WEIGHT[a.priority];
      }
      return a.course.localeCompare(b.course, 'ja');
    });
  }, [assignments, selectedCourse, statusFilter, searchQuery, sortKey, nowMs]);

  const allVisibleSelected =
    filteredAssignments.length > 0 &&
    filteredAssignments.every((a) => selectedIds.includes(a.id));

  const toggleSelectAllVisible = () => {
    if (allVisibleSelected) {
      const visibleSet = new Set(filteredAssignments.map((a) => a.id));
      setSelectedIds((prev) => prev.filter((id) => !visibleSet.has(id)));
    } else {
      const merged = new Set([...selectedIds, ...filteredAssignments.map((a) => a.id)]);
      setSelectedIds(Array.from(merged));
    }
  };

  const viewBreadcrumb =
    activeView === 'storage'
      ? selectedCourse === 'all'
        ? '課題ストレージ / すべての課題'
        : `課題ストレージ / ${selectedCourse}`
      : activeView === 'timeline'
      ? '提出期限タイムライン'
      : activeView === 'notifications'
      ? '通知センター'
      : activeView === 'chat'
      ? 'AI 学習・課題相談'
      : '設定・ストレージ管理';

  const SidebarContent = (
    <div className="flex h-full flex-col justify-between">
      <div className="space-y-6">
        <div className="flex items-center justify-between px-4 pt-5 pb-2">
          <span className="text-base font-bold tracking-tight text-slate-900 whitespace-nowrap">
            CampusVault
          </span>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            className="lg:hidden rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
            aria-label="メニューを閉じる"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <nav className="px-3 space-y-1" aria-label="メインメニュー">
          {(
            [
              {
                key: 'storage',
                label: '課題ストレージ',
                icon: Inbox,
                badge: metrics.pending > 0 ? metrics.pending : null,
              },
              {
                key: 'timeline',
                label: '期限タイムライン',
                icon: CalendarClock,
                badge: metrics.urgent + metrics.overdue > 0 ? metrics.urgent + metrics.overdue : null,
              },
              {
                key: 'notifications',
                label: '通知センター',
                icon: Bell,
                badge: unreadNotificationsCount > 0 ? unreadNotificationsCount : null,
              },
              {
                key: 'chat',
                label: 'AI 学習相談',
                icon: MessageSquare,
                badge: null,
              },
              {
                key: 'settings',
                label: '通知・ストレージ設定',
                icon: Settings,
                badge: null,
              },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = activeView === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => {
                  setActiveView(item.key);
                  setMobileMenuOpen(false);
                }}
                className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <span className="flex items-center gap-2.5 truncate">
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{item.label}</span>
                </span>
                {item.badge !== null && (
                  <span
                    className={`font-mono text-xs tabular-nums ${
                      active ? 'text-slate-300' : 'text-slate-500'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="px-3 pt-2 border-t border-slate-200">
          <div className="px-3 py-2 text-xs font-semibold text-slate-500">科目フォルダ</div>
          <div className="space-y-0.5 max-h-64 overflow-y-auto">
            <button
              type="button"
              onClick={() => {
                setSelectedCourse('all');
                setActiveView('storage');
                setMobileMenuOpen(false);
              }}
              className={`flex w-full items-center justify-between rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                activeView === 'storage' && selectedCourse === 'all'
                  ? 'bg-slate-100 text-slate-900'
                  : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
              }`}
            >
              <span className="flex items-center gap-2 truncate">
                <FolderOpen className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                <span>すべての科目</span>
              </span>
              <span className="font-mono tabular-nums text-slate-400">{assignments.length}</span>
            </button>

            {courses.map((courseName) => {
              const pendingInCourse = assignments.filter(
                (a) => a.course === courseName && a.status === 'pending'
              ).length;
              const isSelected = activeView === 'storage' && selectedCourse === courseName;
              return (
                <button
                  key={courseName}
                  type="button"
                  onClick={() => {
                    setSelectedCourse(courseName);
                    setActiveView('storage');
                    setMobileMenuOpen(false);
                  }}
                  className={`flex w-full items-center justify-between rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                    isSelected
                      ? 'bg-slate-100 text-slate-900'
                      : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                  }`}
                >
                  <span className="truncate pr-2">{courseName}</span>
                  <span className="font-mono tabular-nums text-slate-400 shrink-0">
                    {pendingInCourse}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <div className="border-t border-slate-200 p-4 space-y-3">
        {(isInstallable || isIOS) && !isInstalled && (
          <button
            type="button"
            onClick={() => {
              if (isInstallable) {
                install();
              } else {
                setShowIOSInstallTip(true);
              }
            }}
            className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors"
          >
            <Smartphone className="h-3.5 w-3.5" />
            <span>アプリとしてインストール</span>
          </button>
        )}

        <div className="text-xs text-slate-500 space-y-1">
          <div className="flex items-center justify-between">
            <span>ローカル保存容量</span>
            <span className="font-mono tabular-nums text-slate-700">
              {formatBytes(storageBytes)}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span>プッシュ通知</span>
            <span className="text-slate-700">
              {permissionState === 'granted' ? '有効' : 'アプリ内有効'}
            </span>
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 border-r border-slate-200 bg-white sticky top-0 h-screen">
        {SidebarContent}
      </aside>

      {/* Mobile Drawer Sidebar */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 w-68 max-w-[82vw] bg-white h-full border-r border-slate-200">
            {SidebarContent}
          </aside>
        </div>
      )}

      {/* Main Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar Contract: clean single row */}
        <header className="sticky top-0 z-30 flex items-center justify-between gap-8 border-b border-slate-200 bg-white/95 backdrop-blur-xs px-4 sm:px-8 h-16">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 shrink-0"
              aria-label="メニューを開く"
            >
              <Menu className="h-4 w-4" />
            </button>
            <h1 className="text-sm sm:text-base font-semibold text-slate-900 truncate">
              {viewBreadcrumb}
            </h1>
          </div>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600 shrink-0">
            <button
              type="button"
              onClick={() => setActiveView('storage')}
              className={`whitespace-nowrap shrink-0 transition-colors ${
                activeView === 'storage' ? 'text-slate-900 font-semibold' : 'hover:text-slate-900'
              }`}
            >
              課題一覧
            </button>
            <button
              type="button"
              onClick={() => setActiveView('timeline')}
              className={`whitespace-nowrap shrink-0 transition-colors ${
                activeView === 'timeline' ? 'text-slate-900 font-semibold' : 'hover:text-slate-900'
              }`}
            >
              タイムライン
            </button>
            <button
              type="button"
              onClick={() => setActiveView('notifications')}
              className={`whitespace-nowrap shrink-0 transition-colors ${
                activeView === 'notifications'
                  ? 'text-slate-900 font-semibold'
                  : 'hover:text-slate-900'
              }`}
            >
              通知 ({unreadNotificationsCount})
            </button>
            <button
              type="button"
              onClick={() => setActiveView('chat')}
              className={`whitespace-nowrap shrink-0 transition-colors ${
                activeView === 'chat' ? 'text-slate-900 font-semibold' : 'hover:text-slate-900'
              }`}
            >
              AI相談
            </button>
            <button
              type="button"
              onClick={() => setActiveView('settings')}
              className={`whitespace-nowrap shrink-0 transition-colors ${
                activeView === 'settings' ? 'text-slate-900 font-semibold' : 'hover:text-slate-900'
              }`}
            >
              設定
            </button>
          </nav>

          <div className="shrink-0">
            <button
              type="button"
              onClick={() => {
                setEditingAssignment(null);
                setModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs sm:text-sm font-medium text-white hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="h-4 w-4" />
              <span>課題を追加</span>
            </button>
          </div>
        </header>

        {/* Main Viewport */}
        <main className="flex-1 px-4 sm:px-8 py-6 sm:py-8 max-w-6xl w-full mx-auto">
          {!isLoaded ? (
            <div className="space-y-4">
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                {[0, 1, 2, 3].map((i) => (
                  <div
                    key={i}
                    className="h-22 rounded-xl border border-slate-200 bg-white animate-pulse"
                  />
                ))}
              </div>
              <div className="h-80 rounded-xl border border-slate-200 bg-white animate-pulse" />
            </div>
          ) : activeView === 'storage' ? (
            <div className="space-y-6">
              {/* 4-column summary KPI strip */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="rounded-xl border border-slate-200 bg-white p-4">
                  <div className="text-xs font-medium text-slate-500">未完了の課題</div>
                  <div className="mt-2 flex items-baseline gap-1.5">
                    <span className="font-mono text-2xl font-semibold tabular-nums text-slate-900">
                      {metrics.pending}
                    </span>
                    <span className="text-xs text-slate-500">件</span>
                  </div>
                </div>

                <div className="rounded-xl border border-slate-200 bg-white p-4">
                  <div className="text-xs font-medium text-amber-700">期限間近（24時間以内）</div>
                  <div className="mt-2 flex items-baseline gap-1.5">
                    <span className="font-mono text-2xl font-semibold tabular-nums text-amber-700">
                      {metrics.urgent}
                    </span>
                    <span className="text-xs text-slate-500">件</span>
                  </div>
                </div>

                <div className="rounded-xl border border-slate-200 bg-white p-4">
                  <div className="text-xs font-medium text-red-700">期限超過（未完了）</div>
                  <div className="mt-2 flex items-baseline gap-1.5">
                    <span className="font-mono text-2xl font-semibold tabular-nums text-red-600">
                      {metrics.overdue}
                    </span>
                    <span className="text-xs text-slate-500">件</span>
                  </div>
                </div>

                <div className="rounded-xl border border-slate-200 bg-white p-4">
                  <div className="text-xs font-medium text-emerald-700">完了済み</div>
                  <div className="mt-2 flex items-baseline gap-1.5">
                    <span className="font-mono text-2xl font-semibold tabular-nums text-emerald-700">
                      {metrics.completed}
                    </span>
                    <span className="text-xs text-slate-500">件</span>
                  </div>
                </div>
              </div>

              {/* Opt-in Push Notification Prompt (Inline, never a blocking popup) */}
              {permissionState === 'default' && (
                <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-start gap-3">
                    <BellRing className="h-5 w-5 text-blue-600 shrink-0 mt-0.5" />
                    <div>
                      <p className="text-sm font-medium text-slate-900">
                        期限リマインダーをOSのプッシュ通知で受け取る
                      </p>
                      <p className="mt-0.5 text-xs text-slate-500">
                        提出期限が迫った際や、課題の完了・未完了時にデスクトップやモバイルへ通知を送信できます。
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={handleRequestPermission}
                      className="rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800 transition-colors whitespace-nowrap"
                    >
                      プッシュ通知を許可
                    </button>
                  </div>
                </div>
              )}

              {/* Search, Filter Tabs, Sort & Incomplete Check */}
              <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                <div className="inline-flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1">
                  {(
                    [
                      { key: 'all', label: 'すべて' },
                      { key: 'pending', label: '未完了' },
                      { key: 'urgent', label: '期限間近' },
                      { key: 'overdue', label: '期限超過' },
                      { key: 'completed', label: '完了済み' },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.key}
                      type="button"
                      onClick={() => setStatusFilter(tab.key)}
                      className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                        statusFilter === tab.key
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative flex-1 sm:w-64 sm:flex-initial">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                    <input
                      type="search"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="課題名・科目・提出先を検索"
                      className="w-full rounded-lg border border-slate-200 bg-white pl-8 pr-3 py-1.5 text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
                    />
                  </div>

                  <div className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5">
                    <ArrowUpDown className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                    <select
                      aria-label="並び替え"
                      value={sortKey}
                      onChange={(e) => setSortKey(e.target.value as SortKey)}
                      className="bg-transparent text-xs font-medium text-slate-700 focus:outline-none"
                    >
                      <option value="dueAt">期限が近い順</option>
                      <option value="priority">優先度順</option>
                      <option value="updatedAt">更新が新しい順</option>
                      <option value="course">科目名順</option>
                    </select>
                  </div>

                  <button
                    type="button"
                    onClick={() => setLmsModalOpen(true)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
                  >
                    <RefreshCw
                      className={`h-3.5 w-3.5 text-blue-600 ${isSyncingLms ? 'animate-spin' : ''}`}
                    />
                    Moodle同期
                  </button>

                  <button
                    type="button"
                    onClick={handleRunManualIncompleteCheck}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
                  >
                    <Bell className="h-3.5 w-3.5 text-slate-500" />
                    未完了通知を実行
                  </button>
                </div>
              </div>

              {/* Bulk Selection Toolbar */}
              {selectedIds.length > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-blue-200 bg-blue-50/70 px-4 py-2.5">
                  <span className="font-mono text-xs font-medium tabular-nums text-blue-900">
                    {selectedIds.length} 件選択中
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleBulkAction('complete')}
                      className="rounded-md bg-white border border-slate-200 px-3 py-1 text-xs font-medium text-emerald-700 hover:bg-emerald-50 transition-colors"
                    >
                      完了にする
                    </button>
                    <button
                      type="button"
                      onClick={() => handleBulkAction('incomplete')}
                      className="rounded-md bg-white border border-slate-200 px-3 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors"
                    >
                      未完了にする
                    </button>
                    <button
                      type="button"
                      onClick={() => handleBulkAction('delete')}
                      className="rounded-md bg-white border border-red-200 px-3 py-1 text-xs font-medium text-red-700 hover:bg-red-50 transition-colors"
                    >
                      削除
                    </button>
                  </div>
                </div>
              )}

              {/* High-Density Assignment Storage Table */}
              <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
                {filteredAssignments.length === 0 ? (
                  <div className="px-6 py-16 text-center">
                    <p className="text-sm font-medium text-slate-900">
                      該当する課題が見つかりません
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      検索条件やフィルタを変更するか、新しい課題を登録してください。
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingAssignment(null);
                        setModalOpen(true);
                      }}
                      className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 transition-colors"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      最初の課題を追加
                    </button>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-medium text-slate-500">
                          <th className="w-10 py-3 pl-4 pr-2">
                            <input
                              type="checkbox"
                              aria-label="表示中の課題をすべて選択"
                              checked={allVisibleSelected}
                              onChange={toggleSelectAllVisible}
                              className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-600"
                            />
                          </th>
                          <th className="w-12 py-3 px-2 text-center">完了</th>
                          <th className="py-3 px-3">課題名・科目・提出先</th>
                          <th className="py-3 px-3 whitespace-nowrap">優先度</th>
                          <th className="py-3 px-3 whitespace-nowrap">提出期限</th>
                          <th className="py-3 px-3 whitespace-nowrap">状態</th>
                          <th className="py-3 pl-3 pr-4 text-right whitespace-nowrap">操作</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 text-sm">
                        {filteredAssignments.map((asg) => {
                          const done = asg.status === 'completed';
                          const overdue = isAssignmentOverdue(asg, nowMs);
                          const urgent = isAssignmentUrgent(asg, nowMs);
                          const checked = selectedIds.includes(asg.id);
                          const isHighlighted = highlightedId === asg.id;

                          return (
                            <tr
                              key={asg.id}
                              className={`transition-colors hover:bg-slate-50/80 ${
                                isHighlighted ? 'bg-blue-50/60' : ''
                              }`}
                            >
                              <td className="py-3.5 pl-4 pr-2 align-top">
                                <input
                                  type="checkbox"
                                  aria-label={`${asg.title}を選択`}
                                  checked={checked}
                                  onChange={() =>
                                    setSelectedIds((prev) =>
                                      prev.includes(asg.id)
                                        ? prev.filter((id) => id !== asg.id)
                                        : [...prev, asg.id]
                                    )
                                  }
                                  className="mt-0.5 h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-600"
                                />
                              </td>

                              <td className="py-3.5 px-2 align-top text-center">
                                <button
                                  type="button"
                                  onClick={() => handleToggleStatus(asg)}
                                  aria-label={done ? '未完了に戻す' : '完了にする'}
                                  className={`mx-auto flex h-5 w-5 items-center justify-center rounded border transition-colors ${
                                    done
                                      ? 'border-emerald-600 bg-emerald-600 text-white'
                                      : 'border-slate-300 bg-white text-transparent hover:border-blue-600'
                                  }`}
                                >
                                  <Check className="h-3.5 w-3.5" />
                                </button>
                              </td>

                              <td className="py-3.5 px-3 align-top min-w-[240px]">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingAssignment(asg);
                                    setModalOpen(true);
                                  }}
                                  className={`text-left font-medium hover:text-blue-600 transition-colors ${
                                    done ? 'line-through text-slate-400' : 'text-slate-900'
                                  }`}
                                >
                                  {asg.title}
                                </button>
                                <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500">
                                  <span className="font-medium text-slate-700">{asg.course}</span>
                                  <span aria-hidden="true">·</span>
                                  <span>{asg.submissionTarget}</span>
                                  {asg.source === 'moodle' && (
                                    <>
                                      <span aria-hidden="true">·</span>
                                      <span className="text-blue-600">Moodle同期</span>
                                    </>
                                  )}
                                  {asg.reminderMinutes.length > 0 && !done && (
                                    <>
                                      <span aria-hidden="true">·</span>
                                      <span>
                                        通知:{' '}
                                        {asg.reminderMinutes
                                          .slice(0, 3)
                                          .map((m) => formatThresholdLabel(m))
                                          .join('/')}
                                      </span>
                                    </>
                                  )}
                                </div>
                                {asg.description && (
                                  <p className="mt-1 text-xs text-slate-500 line-clamp-1">
                                    {asg.description}
                                  </p>
                                )}
                              </td>

                              <td className="py-3.5 px-3 align-top whitespace-nowrap">
                                <span
                                  className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-semibold whitespace-nowrap ${
                                    PRIORITY_BADGE[asg.priority].className
                                  }`}
                                >
                                  {PRIORITY_BADGE[asg.priority].label}
                                </span>
                              </td>

                              <td className="py-3.5 px-3 align-top whitespace-nowrap">
                                <div className="font-mono text-xs tabular-nums text-slate-800">
                                  {formatDeadlineJapanese(asg.dueAt)}
                                </div>
                                <div
                                  className={`mt-1 font-mono text-xs tabular-nums ${
                                    done
                                      ? 'text-slate-400'
                                      : overdue
                                      ? 'font-medium text-red-600'
                                      : urgent
                                      ? 'font-medium text-amber-700'
                                      : 'text-slate-500'
                                  }`}
                                >
                                  {formatRelativeCountdown(asg.dueAt, asg.status, nowMs)}
                                </div>
                              </td>

                              <td className="py-3.5 px-3 align-top whitespace-nowrap">
                                {done ? (
                                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
                                    <CheckCircle2 className="h-3.5 w-3.5" />
                                    完了済み
                                  </span>
                                ) : overdue ? (
                                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-red-600">
                                    <AlertCircle className="h-3.5 w-3.5" />
                                    未完了（期限超過）
                                  </span>
                                ) : urgent ? (
                                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-700">
                                    <Clock className="h-3.5 w-3.5" />
                                    期限間近
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600">
                                    <Clock className="h-3.5 w-3.5 text-slate-400" />
                                    未完了
                                  </span>
                                )}
                              </td>

                              <td className="py-3.5 pl-3 pr-4 align-top text-right whitespace-nowrap">
                                <div className="inline-flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingAssignment(asg);
                                      setModalOpen(true);
                                    }}
                                    className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition-colors"
                                    aria-label={`${asg.title}を編集`}
                                  >
                                    <Pencil className="h-3.5 w-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteAssignment(asg)}
                                    className="rounded-md p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-600 transition-colors"
                                    aria-label={`${asg.title}を削除`}
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          ) : activeView === 'timeline' ? (
            <TimelineView
              assignments={assignments}
              nowMs={nowMs}
              onToggleStatus={handleToggleStatus}
              onEdit={(asg) => {
                setEditingAssignment(asg);
                setModalOpen(true);
              }}
            />
          ) : activeView === 'notifications' ? (
            <NotificationCenter
              notifications={notifications}
              onMarkAllRead={() =>
                setNotifications((prev) => prev.map((n) => ({ ...n, read: true })))
              }
              onMarkRead={(id) =>
                setNotifications((prev) =>
                  prev.map((n) => (n.id === id ? { ...n, read: true } : n))
                )
              }
              onClearAll={() => setNotifications([])}
              onRunIncompleteCheck={handleRunManualIncompleteCheck}
              onJumpToAssignment={handleJumpToAssignment}
            />
          ) : activeView === 'chat' ? (
            <ChatAssistantView assignments={assignments} nowMs={nowMs} />
          ) : (
            <SettingsView
              settings={settings}
              permissionState={permissionState}
              courses={courses}
              storageBytes={storageBytes}
              assignmentCount={assignments.length}
              isPWAInstallable={isInstallable}
              isPWAInstalled={isInstalled}
              isIOS={isIOS}
              onUpdateSettings={(patch) => setSettings((prev) => ({ ...prev, ...patch }))}
              onRequestPermission={handleRequestPermission}
              onSendTestPush={handleSendTestPush}
              onAddCourse={(name) =>
                setCourses((prev) => (prev.includes(name) ? prev : [...prev, name]))
              }
              onRemoveCourse={(name) =>
                setCourses((prev) => prev.filter((c) => c !== name))
              }
              onExportJSON={handleExportJSON}
              onImportJSON={handleImportJSON}
              onResetVault={handleResetVault}
              onInstallPWA={() => {
                install();
              }}
              onOpenLmsSync={() => setLmsModalOpen(true)}
            />
          )}
        </main>
      </div>

      {/* Create / Edit Assignment Modal */}
      <AssignmentModal
        isOpen={modalOpen}
        editingAssignment={editingAssignment}
        courses={courses}
        defaultReminders={settings.defaultReminderMinutes}
        onClose={() => {
          setModalOpen(false);
          setEditingAssignment(null);
        }}
        onSave={handleSaveAssignment}
      />

      {/* Moodle LMS Sync Modal */}
      <LmsSyncModal
        isOpen={lmsModalOpen}
        config={settings.lmsSync}
        isSyncing={isSyncingLms}
        onClose={() => setLmsModalOpen(false)}
        onUpdateConfig={(patch) =>
          setSettings((prev) => ({
            ...prev,
            lmsSync: { ...prev.lmsSync, ...patch },
          }))
        }
        onSyncFromUrl={syncMoodleFromUrl}
        onImportParsedEvents={importParsedLmsEvents}
      />

      {/* iOS PWA Install Instruction Modal */}
      {showIOSInstallTip && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-sm rounded-xl border border-slate-200 bg-white p-6 shadow-lg">
            <h3 className="text-base font-semibold text-slate-900">
              iPhone / iPad でホーム画面に追加
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              1. Safari下部の「共有」アイコンをタップします。
              <br />
              2. 「ホーム画面に追加」を選択すると、専用アプリとして利用できます。
            </p>
            <button
              type="button"
              onClick={() => setShowIOSInstallTip(false)}
              className="mt-5 w-full rounded-lg bg-slate-900 py-2 text-sm font-medium text-white hover:bg-slate-800 transition-colors"
            >
              閉じる
            </button>
          </div>
        </div>
      )}

      {/* Real-Time Notification Toasts */}
      <ToastStack
        toasts={toasts}
        onDismiss={(id) => setToasts((prev) => prev.filter((t) => t.id !== id))}
        onSelectNotification={(notif) => {
          setNotifications((prev) =>
            prev.map((n) => (n.id === notif.id ? { ...n, read: true } : n))
          );
          if (notif.assignmentId) {
            handleJumpToAssignment(notif.assignmentId);
          } else {
            setActiveView('notifications');
          }
          setToasts((prev) => prev.filter((t) => t.id !== notif.id));
        }}
      />
    </div>
  );
}
