import React, { useRef, useState } from 'react';
import { Bell, Download, Upload, Trash2, Plus, RefreshCw, Send, Smartphone } from 'lucide-react';
import { NotificationSettings } from '../types/assignment';
import {
  BrowserPermissionState,
  formatDeadlineJapanese,
  REMINDER_PRESETS,
} from '../lib/notifications';
import { formatBytes } from '../lib/storage';

interface SettingsViewProps {
  settings: NotificationSettings;
  permissionState: BrowserPermissionState;
  courses: string[];
  storageBytes: number;
  assignmentCount: number;
  isPWAInstallable: boolean;
  isPWAInstalled: boolean;
  isIOS: boolean;
  onUpdateSettings: (patch: Partial<NotificationSettings>) => void;
  onRequestPermission: () => void;
  onSendTestPush: () => void;
  onAddCourse: (name: string) => void;
  onRemoveCourse: (name: string) => void;
  onExportJSON: () => void;
  onImportJSON: (file: File) => void;
  onResetVault: () => void;
  onInstallPWA: () => void;
  onOpenLmsSync: () => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  settings,
  permissionState,
  courses,
  storageBytes,
  assignmentCount,
  isPWAInstallable,
  isPWAInstalled,
  isIOS,
  onUpdateSettings,
  onRequestPermission,
  onSendTestPush,
  onAddCourse,
  onRemoveCourse,
  onExportJSON,
  onImportJSON,
  onResetVault,
  onInstallPWA,
  onOpenLmsSync,
}) => {
  const [newCourse, setNewCourse] = useState('');
  const [confirmReset, setConfirmReset] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const toggleDefaultThreshold = (minutes: number) => {
    const exists = settings.defaultReminderMinutes.includes(minutes);
    const next = exists
      ? settings.defaultReminderMinutes.filter((m) => m !== minutes)
      : [...settings.defaultReminderMinutes, minutes].sort((a, b) => b - a);
    onUpdateSettings({ defaultReminderMinutes: next });
  };

  const handleCourseSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newCourse.trim();
    if (!trimmed) return;
    onAddCourse(trimmed);
    setNewCourse('');
  };

  return (
    <div className="space-y-8 max-w-4xl">
      <div>
        <h2 className="text-lg font-semibold text-slate-900">通知・ストレージ設定</h2>
        <p className="mt-1 text-sm text-slate-500">
          プッシュ通知の受信設定、リマインダー時刻、科目フォルダ、データバックアップを管理します。
        </p>
      </div>

      <section className="rounded-xl border border-slate-200 bg-white divide-y divide-slate-200">
        <div className="flex flex-col gap-4 p-6 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">ブラウザ・プッシュ通知</h3>
            <p className="mt-1 text-xs text-slate-500">
              期限間近のリマインダーや完了・未完了通知をOSの通知領域へ配信します。
            </p>
            <div className="mt-2 flex items-center gap-2 text-xs">
              <span className="text-slate-500">現在の権限状態:</span>
              <span
                className={`font-medium ${
                  permissionState === 'granted'
                    ? 'text-emerald-700'
                    : permissionState === 'denied'
                    ? 'text-red-600'
                    : 'text-amber-700'
                }`}
              >
                {permissionState === 'granted'
                  ? '許可済み（プッシュ受信可能）'
                  : permissionState === 'denied'
                  ? 'ブロック中（ブラウザ設定から許可してください）'
                  : permissionState === 'unsupported'
                  ? 'このブラウザでは非対応（アプリ内通知のみ）'
                  : '未許可'}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {permissionState !== 'granted' && permissionState !== 'unsupported' && (
              <button
                type="button"
                onClick={onRequestPermission}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700 transition-colors whitespace-nowrap"
              >
                <Bell className="h-3.5 w-3.5" />
                プッシュ通知を許可
              </button>
            )}
            <button
              type="button"
              onClick={onSendTestPush}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap"
            >
              <Send className="h-3.5 w-3.5" />
              テスト通知を送信
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 divide-y divide-slate-200 sm:grid-cols-2 sm:divide-y-0 sm:divide-x">
          <label className="flex items-start justify-between gap-4 p-6 cursor-pointer">
            <div>
              <div className="text-sm font-medium text-slate-900">課題完了通知</div>
              <p className="mt-1 text-xs text-slate-500">
                課題を完了にチェックした際、完了通知を送信します。
              </p>
            </div>
            <input
              type="checkbox"
              checked={settings.notifyOnComplete}
              onChange={(e) => onUpdateSettings({ notifyOnComplete: e.target.checked })}
              className="mt-1 h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-600"
            />
          </label>

          <label className="flex items-start justify-between gap-4 p-6 cursor-pointer">
            <div>
              <div className="text-sm font-medium text-slate-900">課題未完了通知</div>
              <p className="mt-1 text-xs text-slate-500">
                未完了への変更時および期限超過・未完了課題の定期確認時に通知します。
              </p>
            </div>
            <input
              type="checkbox"
              checked={settings.notifyOnIncomplete}
              onChange={(e) => onUpdateSettings({ notifyOnIncomplete: e.target.checked })}
              className="mt-1 h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-600"
            />
          </label>
        </div>

        <div className="grid grid-cols-1 gap-6 p-6 sm:grid-cols-2">
          <div>
            <label
              htmlFor="incomplete-interval"
              className="block text-sm font-medium text-slate-900"
            >
              未完了課題の定期チェック間隔
            </label>
            <p className="mt-1 text-xs text-slate-500">
              未完了または期限超過の課題が残っている場合に通知する間隔です。
            </p>
            <select
              id="incomplete-interval"
              value={settings.incompleteCheckIntervalMinutes}
              onChange={(e) =>
                onUpdateSettings({ incompleteCheckIntervalMinutes: Number(e.target.value) })
              }
              className="mt-3 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
            >
              <option value={60}>1時間ごと</option>
              <option value={180}>3時間ごと</option>
              <option value={720}>12時間ごと</option>
              <option value={1440}>24時間ごと（1日1回）</option>
              <option value={0}>手動確認とステータス変更時のみ</option>
            </select>
          </div>

          <label className="flex items-start justify-between gap-4 cursor-pointer">
            <div>
              <div className="text-sm font-medium text-slate-900">通知チャイム音</div>
              <p className="mt-1 text-xs text-slate-500">
                完了通知および期限リマインダー発生時に控えめな効果音を再生します。
              </p>
            </div>
            <input
              type="checkbox"
              checked={settings.soundEnabled}
              onChange={(e) => onUpdateSettings({ soundEnabled: e.target.checked })}
              className="mt-1 h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-600"
            />
          </label>
        </div>

        <div className="p-6">
          <div className="text-sm font-medium text-slate-900">
            新規課題のデフォルト・期限リマインダー
          </div>
          <p className="mt-1 text-xs text-slate-500">
            新しい課題を登録する際に自動選択されるプッシュ通知のタイミングです。
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            {REMINDER_PRESETS.map((preset) => {
              const active = settings.defaultReminderMinutes.includes(preset.minutes);
              return (
                <button
                  key={preset.minutes}
                  type="button"
                  onClick={() => toggleDefaultThreshold(preset.minutes)}
                  className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    active
                      ? 'border-blue-600 bg-blue-50 text-blue-700'
                      : 'border-slate-200 bg-white text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">科目フォルダ管理</h3>
          <p className="mt-1 text-xs text-slate-500">
            課題登録時に選択できる大学の講義・科目リストをカスタマイズします。
          </p>
        </div>

        <form onSubmit={handleCourseSubmit} className="flex gap-2">
          <input
            type="text"
            value={newCourse}
            onChange={(e) => setNewCourse(e.target.value)}
            placeholder="新しい科目名を追加（例: 応用統計学）"
            maxLength={80}
            className="flex-1 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
          />
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="h-3.5 w-3.5" />
            科目を追加
          </button>
        </form>

        <ul className="divide-y divide-slate-200 border border-slate-200 rounded-lg">
          {courses.map((c) => (
            <li key={c} className="flex items-center justify-between px-4 py-2.5 text-sm">
              <span className="text-slate-800">{c}</span>
              <button
                type="button"
                onClick={() => onRemoveCourse(c)}
                className="text-xs font-medium text-slate-400 hover:text-red-600 transition-colors"
              >
                削除
              </button>
            </li>
          ))}
        </ul>
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">Moodle LMS カレンダー連携</h3>
          <p className="mt-1 text-xs text-slate-500">
            Moodleの「カレンダーエクスポートURL（.ics）」を設定すると、大学の課題・期限を自動で取り込めます。
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-slate-600">
            <span>状態: {settings.lmsSync.icsUrl ? 'URL設定済み' : '未設定'}</span>
            {settings.lmsSync.lastSyncedAt && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">
                  最終同期 {formatDeadlineJapanese(settings.lmsSync.lastSyncedAt)}
                </span>
              </>
            )}
          </div>
        </div>
        <button
          type="button"
          onClick={onOpenLmsSync}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
        >
          <RefreshCw className="h-3.5 w-3.5 text-blue-600" />
          LMS連携を設定・同期
        </button>
      </section>

      <section className="rounded-xl border border-slate-200 bg-white divide-y divide-slate-200">
        <div className="flex flex-col gap-4 p-6 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">ローカルストレージ・バックアップ</h3>
            <p className="mt-1 text-xs text-slate-500">
              すべての課題データは端末内のIndexedDBに自動保存されています。JSON形式でバックアップできます。
            </p>
            <div className="mt-2 flex items-center gap-3 font-mono text-xs tabular-nums text-slate-600">
              <span>登録課題数: {assignmentCount} 件</span>
              <span aria-hidden="true">·</span>
              <span>ストレージ容量: {formatBytes(storageBytes)}</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onExportJSON}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" />
              JSONエクスポート
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap"
            >
              <Upload className="h-3.5 w-3.5" />
              JSON復元
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) onImportJSON(file);
                e.target.value = '';
              }}
            />
          </div>
        </div>

        {(isPWAInstallable || isIOS) && !isPWAInstalled && (
          <div className="flex flex-col gap-3 p-6 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h4 className="text-sm font-medium text-slate-900">アプリとしてインストール (PWA)</h4>
              <p className="mt-1 text-xs text-slate-500">
                {isIOS
                  ? 'Safariの共有メニューから「ホーム画面に追加」を選ぶと専用アプリとして利用できます。'
                  : 'デスクトップやスマートフォンのホーム画面にインストールして素早くアクセスできます。'}
              </p>
            </div>
            {isPWAInstallable && (
              <button
                type="button"
                onClick={onInstallPWA}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
              >
                <Smartphone className="h-3.5 w-3.5" />
                アプリをインストール
              </button>
            )}
          </div>
        )}

        <div className="flex flex-col gap-3 p-6 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h4 className="text-sm font-medium text-red-700">ストレージ初期化</h4>
            <p className="mt-1 text-xs text-slate-500">
              現在の課題と通知履歴を初期サンプル状態に戻します。
            </p>
          </div>
          {!confirmReset ? (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-white px-3.5 py-2 text-xs font-medium text-red-700 hover:bg-red-50 transition-colors whitespace-nowrap shrink-0"
            >
              <Trash2 className="h-3.5 w-3.5" />
              初期データに戻す
            </button>
          ) : (
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                やめる
              </button>
              <button
                type="button"
                onClick={() => {
                  onResetVault();
                  setConfirmReset(false);
                }}
                className="rounded-lg bg-red-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-red-700"
              >
                初期化を実行
              </button>
            </div>
          )}
        </div>
      </section>
    </div>
  );
};
