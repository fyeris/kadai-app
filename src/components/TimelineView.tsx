import React, { useMemo } from 'react';
import { Check, Clock, AlertCircle, CheckCircle2 } from 'lucide-react';
import { Assignment } from '../types/assignment';
import {
  formatDeadlineJapanese,
  formatRelativeCountdown,
  isAssignmentOverdue,
  isAssignmentUrgent,
} from '../lib/notifications';

interface TimelineViewProps {
  assignments: Assignment[];
  nowMs: number;
  onToggleStatus: (assignment: Assignment) => void;
  onEdit: (assignment: Assignment) => void;
}

export const TimelineView: React.FC<TimelineViewProps> = ({
  assignments,
  nowMs,
  onToggleStatus,
  onEdit,
}) => {
  const buckets = useMemo(() => {
    const overdue: Assignment[] = [];
    const within24h: Assignment[] = [];
    const within7d: Assignment[] = [];
    const later: Assignment[] = [];
    const completed: Assignment[] = [];

    const sorted = [...assignments].sort(
      (a, b) => new Date(a.dueAt).getTime() - new Date(b.dueAt).getTime()
    );

    for (const asg of sorted) {
      if (asg.status === 'completed') {
        completed.push(asg);
        continue;
      }
      const diff = new Date(asg.dueAt).getTime() - nowMs;
      if (diff < 0) {
        overdue.push(asg);
      } else if (diff <= 24 * 60 * 60 * 1000) {
        within24h.push(asg);
      } else if (diff <= 7 * 24 * 60 * 60 * 1000) {
        within7d.push(asg);
      } else {
        later.push(asg);
      }
    }

    return [
      { id: 'overdue', title: '期限超過（未完了）', items: overdue, tone: 'text-red-700' },
      { id: '24h', title: '24時間以内に提出', items: within24h, tone: 'text-amber-700' },
      { id: '7d', title: '今週〜7日以内', items: within7d, tone: 'text-slate-900' },
      { id: 'later', title: 'それ以降の予定', items: later, tone: 'text-slate-700' },
      { id: 'done', title: '完了済みアーカイブ', items: completed, tone: 'text-emerald-700' },
    ];
  }, [assignments, nowMs]);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold text-slate-900">提出期限タイムライン</h2>
        <p className="mt-1 text-sm text-slate-500">
          残り時間別に課題を整理しています。期限が迫っている課題から優先的に処理できます。
        </p>
      </div>

      <div className="space-y-6">
        {buckets.map((bucket) => (
          <section
            key={bucket.id}
            className="overflow-hidden rounded-xl border border-slate-200 bg-white"
          >
            <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50/70 px-5 py-3">
              <h3 className={`text-sm font-semibold ${bucket.tone}`}>{bucket.title}</h3>
              <span className="font-mono text-xs tabular-nums text-slate-500">
                {bucket.items.length} 件
              </span>
            </div>

            {bucket.items.length === 0 ? (
              <div className="px-5 py-6 text-xs text-slate-500">該当する課題はありません。</div>
            ) : (
              <ul className="divide-y divide-slate-200">
                {bucket.items.map((asg) => {
                  const overdue = isAssignmentOverdue(asg, nowMs);
                  const urgent = isAssignmentUrgent(asg, nowMs);
                  const done = asg.status === 'completed';

                  return (
                    <li
                      key={asg.id}
                      className="flex flex-col gap-3 px-5 py-3.5 hover:bg-slate-50/80 transition-colors sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        <button
                          type="button"
                          onClick={() => onToggleStatus(asg)}
                          aria-label={done ? '未完了に戻す' : '完了にする'}
                          className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded border transition-colors ${
                            done
                              ? 'border-emerald-600 bg-emerald-600 text-white'
                              : 'border-slate-300 bg-white text-transparent hover:border-blue-600'
                          }`}
                        >
                          <Check className="h-3.5 w-3.5" />
                        </button>
                        <div className="min-w-0">
                          <button
                            type="button"
                            onClick={() => onEdit(asg)}
                            className={`text-left text-sm font-medium hover:text-blue-600 transition-colors ${
                              done ? 'line-through text-slate-400' : 'text-slate-900'
                            }`}
                          >
                            {asg.title}
                          </button>
                          <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                            <span>{asg.course}</span>
                            <span aria-hidden="true">·</span>
                            <span>{asg.submissionTarget}</span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-4 pl-8 sm:pl-0 shrink-0">
                        <div className="text-right">
                          <div className="font-mono text-xs tabular-nums text-slate-700">
                            {formatDeadlineJapanese(asg.dueAt)}
                          </div>
                          <div
                            className={`mt-0.5 flex items-center justify-end gap-1 font-mono text-xs tabular-nums ${
                              done
                                ? 'text-emerald-700'
                                : overdue
                                ? 'text-red-600 font-medium'
                                : urgent
                                ? 'text-amber-700 font-medium'
                                : 'text-slate-500'
                            }`}
                          >
                            {done ? (
                              <CheckCircle2 className="h-3 w-3" />
                            ) : overdue ? (
                              <AlertCircle className="h-3 w-3" />
                            ) : (
                              <Clock className="h-3 w-3" />
                            )}
                            <span>{formatRelativeCountdown(asg.dueAt, asg.status, nowMs)}</span>
                          </div>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        ))}
      </div>
    </div>
  );
};
