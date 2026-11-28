import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { Assignment, AssignmentPriority } from '../types/assignment';
import { REMINDER_PRESETS } from '../lib/notifications';

interface AssignmentModalProps {
  isOpen: boolean;
  editingAssignment: Assignment | null;
  courses: string[];
  defaultReminders: number[];
  onClose: () => void;
  onSave: (payload: {
    id?: string;
    title: string;
    course: string;
    description: string;
    submissionTarget: string;
    dueAt: string;
    priority: AssignmentPriority;
    reminderMinutes: number[];
  }) => void;
}

function toLocalDateTimeInputValue(iso?: string): string {
  const date = iso ? new Date(iso) : new Date(Date.now() + 24 * 60 * 60 * 1000);
  if (Number.isNaN(date.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export const AssignmentModal: React.FC<AssignmentModalProps> = ({
  isOpen,
  editingAssignment,
  courses,
  defaultReminders,
  onClose,
  onSave,
}) => {
  const [title, setTitle] = useState('');
  const [course, setCourse] = useState('');
  const [customCourse, setCustomCourse] = useState('');
  const [submissionTarget, setSubmissionTarget] = useState('');
  const [dueLocal, setDueLocal] = useState('');
  const [priority, setPriority] = useState<AssignmentPriority>('medium');
  const [reminderMinutes, setReminderMinutes] = useState<number[]>(defaultReminders);
  const [description, setDescription] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setError('');
    if (editingAssignment) {
      setTitle(editingAssignment.title);
      if (courses.includes(editingAssignment.course)) {
        setCourse(editingAssignment.course);
        setCustomCourse('');
      } else {
        setCourse('__custom__');
        setCustomCourse(editingAssignment.course);
      }
      setSubmissionTarget(editingAssignment.submissionTarget);
      setDueLocal(toLocalDateTimeInputValue(editingAssignment.dueAt));
      setPriority(editingAssignment.priority);
      setReminderMinutes(editingAssignment.reminderMinutes);
      setDescription(editingAssignment.description);
    } else {
      setTitle('');
      setCourse(courses[0] || '__custom__');
      setCustomCourse('');
      setSubmissionTarget('大学LMS (Moodle)');
      setDueLocal(toLocalDateTimeInputValue());
      setPriority('medium');
      setReminderMinutes(defaultReminders);
      setDescription('');
    }
  }, [isOpen, editingAssignment, courses, defaultReminders]);

  if (!isOpen) return null;

  const toggleThreshold = (minutes: number) => {
    setReminderMinutes((prev) =>
      prev.includes(minutes) ? prev.filter((m) => m !== minutes) : [...prev, minutes].sort((a, b) => b - a)
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const resolvedCourse = (course === '__custom__' ? customCourse : course).trim();
    if (!title.trim()) {
      setError('課題名を入力してください。');
      return;
    }
    if (!resolvedCourse) {
      setError('科目名を選択または入力してください。');
      return;
    }
    const parsedDue = new Date(dueLocal);
    if (!dueLocal || Number.isNaN(parsedDue.getTime())) {
      setError('有効な提出期限日時を指定してください。');
      return;
    }

    onSave({
      id: editingAssignment?.id,
      title: title.trim(),
      course: resolvedCourse,
      description: description.trim(),
      submissionTarget: submissionTarget.trim() || '未指定',
      dueAt: parsedDue.toISOString(),
      priority,
      reminderMinutes,
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="assignment-modal-title"
    >
      <div className="w-full max-w-xl border border-slate-200 bg-white rounded-xl shadow-lg overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <h2 id="assignment-modal-title" className="text-base font-semibold text-slate-900">
            {editingAssignment ? '課題を編集' : '新しい課題をストレージに登録'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition-colors focus-visible:outline-2 focus-visible:outline-blue-600"
            aria-label="閉じる"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5 max-h-[82vh] overflow-y-auto">
          {error && (
            <div className="border border-red-200 bg-red-50 px-3.5 py-2.5 rounded-lg text-sm text-red-700">
              {error}
            </div>
          )}

          <div>
            <label htmlFor="asg-title" className="block text-sm font-medium text-slate-700 mb-1.5">
              課題名 <span className="text-red-600">*</span>
            </label>
            <input
              id="asg-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="例: 第7回 データベース正規化レポート"
              maxLength={160}
              className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
              autoFocus
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="asg-course" className="block text-sm font-medium text-slate-700 mb-1.5">
                科目・講義名 <span className="text-red-600">*</span>
              </label>
              <select
                id="asg-course"
                value={course}
                onChange={(e) => setCourse(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
              >
                {courses.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
                <option value="__custom__">+ 新しい科目を入力</option>
              </select>
              {course === '__custom__' && (
                <input
                  type="text"
                  value={customCourse}
                  onChange={(e) => setCustomCourse(e.target.value)}
                  placeholder="科目名を入力"
                  maxLength={80}
                  className="mt-2 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
                />
              )}
            </div>

            <div>
              <label htmlFor="asg-due" className="block text-sm font-medium text-slate-700 mb-1.5">
                提出期限 <span className="text-red-600">*</span>
              </label>
              <input
                id="asg-due"
                type="datetime-local"
                value={dueLocal}
                onChange={(e) => setDueLocal(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm tabular-nums text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="asg-target" className="block text-sm font-medium text-slate-700 mb-1.5">
                提出先・保管場所
              </label>
              <input
                id="asg-target"
                type="text"
                value={submissionTarget}
                onChange={(e) => setSubmissionTarget(e.target.value)}
                placeholder="例: Moodle / Google Classroom / GitHub"
                maxLength={120}
                className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
              />
            </div>

            <div>
              <span className="block text-sm font-medium text-slate-700 mb-1.5">優先度</span>
              <div className="grid grid-cols-3 gap-1 rounded-lg bg-slate-100 p-1">
                {(
                  [
                    { value: 'high', label: '高' },
                    { value: 'medium', label: '中' },
                    { value: 'low', label: '低' },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.value}
                    type="button"
                    onClick={() => setPriority(item.value)}
                    className={`rounded-md py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                      priority === item.value
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div>
            <span className="block text-sm font-medium text-slate-700 mb-1.5">
              期限前プッシュ通知タイミング
            </span>
            <div className="flex flex-wrap gap-2">
              {REMINDER_PRESETS.map((preset) => {
                const active = reminderMinutes.includes(preset.minutes);
                return (
                  <button
                    key={preset.minutes}
                    type="button"
                    onClick={() => toggleThreshold(preset.minutes)}
                    className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? 'border-blue-600 bg-blue-50 text-blue-700'
                        : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:text-slate-900'
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label htmlFor="asg-desc" className="block text-sm font-medium text-slate-700 mb-1.5">
              課題メモ・提出要件
            </label>
            <textarea
              id="asg-desc"
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="文字数指定、ファイル形式、参考文献のメモなどを記録できます。"
              maxLength={1000}
              className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
            />
          </div>

          <div className="flex items-center justify-end gap-3 border-t border-slate-200 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
            >
              キャンセル
            </button>
            <button
              type="submit"
              className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
            >
              {editingAssignment ? '変更を保存' : 'ストレージに保存'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
