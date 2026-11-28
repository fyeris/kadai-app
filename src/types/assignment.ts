export type AssignmentStatus = 'pending' | 'completed';

export type AssignmentPriority = 'high' | 'medium' | 'low';

export interface Assignment {
  id: string;
  title: string;
  course: string;
  description: string;
  submissionTarget: string;
  dueAt: string;
  status: AssignmentStatus;
  priority: AssignmentPriority;
  reminderMinutes: number[];
  sentReminderThresholds: number[];
  createdAt: string;
  updatedAt: string;
  completedAt: string | null;
  externalUid?: string;
  source?: 'manual' | 'moodle';
}

export type NotificationKind = 'completed' | 'incomplete' | 'deadline' | 'system';

export interface AppNotification {
  id: string;
  kind: NotificationKind;
  title: string;
  message: string;
  assignmentId?: string;
  assignmentTitle?: string;
  course?: string;
  createdAt: string;
  read: boolean;
  pushedToOS: boolean;
}

export interface LmsSyncConfig {
  icsUrl: string;
  autoSyncOnLoad: boolean;
  excludeStartEvents: boolean;
  presetTimeOverride: 'keep' | 'recentupcoming' | 'monthnow';
  lastSyncedAt: string | null;
}

export interface NotificationSettings {
  pushEnabled: boolean;
  notifyOnComplete: boolean;
  notifyOnIncomplete: boolean;
  incompleteCheckIntervalMinutes: number;
  defaultReminderMinutes: number[];
  soundEnabled: boolean;
  lastIncompleteDigestAt: string | null;
  lmsSync: LmsSyncConfig;
}

export interface ParsedLmsEvent {
  uid: string;
  title: string;
  rawSummary: string;
  course: string;
  description: string;
  dueAt: string;
  eventKind: 'deadline' | 'open' | 'other';
}

export interface VaultSnapshot {
  version: number;
  exportedAt: string;
  assignments: Assignment[];
  notifications: AppNotification[];
  settings: NotificationSettings;
  courses: string[];
}

export type ActiveView = 'storage' | 'timeline' | 'notifications' | 'chat' | 'settings';

export type StatusFilter = 'all' | 'pending' | 'urgent' | 'overdue' | 'completed';

export type SortKey = 'dueAt' | 'updatedAt' | 'priority' | 'course';

export type ChatRolePreset = 'planner' | 'writing' | 'tutor';

export interface ChatMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
  createdAt: string;
  model?: string;
}
