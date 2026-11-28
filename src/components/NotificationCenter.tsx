import React, { useMemo, useState } from 'react';
import { AlertCircle, BellRing, CheckCheck, CheckCircle2, Info, Trash2 } from 'lucide-react';
import { AppNotification, NotificationKind } from '../types/assignment';
import { formatDeadlineJapanese } from '../lib/notifications';

interface NotificationCenterProps {
  notifications: AppNotification[];
  onMarkAllRead: () => void;
  onMarkRead: (id: string) => void;
  onClearAll: () => void;
  onRunIncompleteCheck: () => void;
  onJumpToAssignment: (assignmentId: string) => void;
}

export const NotificationCenter: React.FC<NotificationCenterProps> = ({
  notifications,
  onMarkAllRead,
  onMarkRead,
  onClearAll,
  onRunIncompleteCheck,
  onJumpToAssignment,
}) => {
  const [filter, setFilter] = useState<'all' | NotificationKind>('all');

  const filtered = useMemo(() => {
    if (filter === 'all') return notifications;
    return notifications.filter((n) => n.kind === filter);
  }, [notifications, filter]);

  const counts = useMemo(() => {
    return {
      all: notifications.length,
      completed: notifications.filter((n) => n.kind === 'completed').length,
      incomplete: notifications.filter((n) => n.kind === 'incomplete').length,
      deadline: notifications.filter((n) => n.kind === 'deadline').length,
    };
  }, [notifications]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">通知センター</h2>
          <p className="mt-1 text-sm text-slate-500">
            課題完了通知・課題未完了通知・期限間近リマインダーの送信履歴を管理します。
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onRunIncompleteCheck}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
          >
            <AlertCircle className="h-3.5 w-3.5 text-red-600" />
            未完了課題を確認通知
          </button>
          <button
            type="button"
            onClick={onMarkAllRead}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
          >
            <CheckCheck className="h-3.5 w-3.5 text-slate-600" />
            すべて既読
          </button>
          {notifications.length > 0 && (
            <button
              type="button"
              onClick={onClearAll}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-600 hover:border-red-200 hover:text-red-700 transition-colors whitespace-nowrap shrink-0"
            >
              <Trash2 className="h-3.5 w-3.5" />
              履歴を消去
            </button>
          )}
        </div>
      </div>

      <div className="inline-flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1">
        {(
          [
            { key: 'all', label: 'すべて', count: counts.all },
            { key: 'deadline', label: '期限リマインダー', count: counts.deadline },
            { key: 'completed', label: '完了通知', count: counts.completed },
            { key: 'incomplete', label: '未完了通知', count: counts.incomplete },
          ] as const
        ).map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setFilter(tab.key)}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              filter === tab.key
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {tab.label}
            <span className="ml-1.5 font-mono tabular-nums text-slate-400">{tab.count}</span>
          </button>
        ))}
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        {filtered.length === 0 ? (
          <div className="px-6 py-14 text-center">
            <p className="text-sm font-medium text-slate-900">表示できる通知はありません</p>
            <p className="mt-1 text-xs text-slate-500">
              課題の完了・未完了の切り替えや提出期限が近づくと、ここに自動で記録されます。
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-slate-200">
            {filtered.map((item) => {
              const kindMeta =
                item.kind === 'completed'
                  ? {
                      icon: <CheckCircle2 className="h-4 w-4 text-emerald-600" />,
                      label: '完了通知',
                      color: 'text-emerald-700',
                    }
                  : item.kind === 'deadline'
                  ? {
                      icon: <BellRing className="h-4 w-4 text-amber-600" />,
                      label: '期限プッシュ通知',
                      color: 'text-amber-700',
                    }
                  : item.kind === 'incomplete'
                  ? {
                      icon: <AlertCircle className="h-4 w-4 text-red-600" />,
                      label: '未完了通知',
                      color: 'text-red-700',
                    }
                  : {
                      icon: <Info className="h-4 w-4 text-blue-600" />,
                      label: 'システム通知',
                      color: 'text-blue-700',
                    };

              return (
                <li
                  key={item.id}
                  className={`flex flex-col gap-2 px-5 py-4 transition-colors sm:flex-row sm:items-center sm:justify-between ${
                    item.read ? 'bg-white' : 'bg-blue-50/35'
                  }`}
                >
                  <div className="flex items-start gap-3.5 min-w-0">
                    <div className="mt-0.5 shrink-0">{kindMeta.icon}</div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className={`font-semibold ${kindMeta.color}`}>{kindMeta.label}</span>
                        <span aria-hidden="true" className="text-slate-300">
                          ·
                        </span>
                        <span className="font-medium text-slate-900">{item.title}</span>
                        {item.course && (
                          <>
                            <span aria-hidden="true" className="text-slate-300">
                              ·
                            </span>
                            <span className="text-slate-500">{item.course}</span>
                          </>
                        )}
                        {item.pushedToOS && (
                          <>
                            <span aria-hidden="true" className="text-slate-300">
                              ·
                            </span>
                            <span className="text-slate-500">プッシュ送信済</span>
                          </>
                        )}
                        {!item.read && (
                          <>
                            <span aria-hidden="true" className="text-slate-300">
                              ·
                            </span>
                            <span className="font-semibold text-blue-600">未読</span>
                          </>
                        )}
                      </div>
                      <p className="mt-1 text-sm text-slate-700">{item.message}</p>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 pl-7 sm:pl-0 shrink-0">
                    <span className="font-mono text-xs tabular-nums text-slate-500">
                      {formatDeadlineJapanese(item.createdAt)}
                    </span>
                    {item.assignmentId && (
                      <button
                        type="button"
                        onClick={() => {
                          onMarkRead(item.id);
                          onJumpToAssignment(item.assignmentId!);
                        }}
                        className="rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap"
                      >
                        課題を見る
                      </button>
                    )}
                    {!item.read && (
                      <button
                        type="button"
                        onClick={() => onMarkRead(item.id)}
                        className="text-xs font-medium text-blue-600 hover:text-blue-700 whitespace-nowrap"
                      >
                        既読にする
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
};
