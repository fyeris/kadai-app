import React, { useRef, useState } from 'react';
import { RefreshCw, Upload, X, CheckCircle2, AlertCircle } from 'lucide-react';
import { LmsSyncConfig, ParsedLmsEvent } from '../types/assignment';
import { formatDeadlineJapanese } from '../lib/notifications';
import { parseIcsEvents } from '../lib/icsParser';

interface LmsSyncModalProps {
  isOpen: boolean;
  config: LmsSyncConfig;
  isSyncing: boolean;
  onClose: () => void;
  onUpdateConfig: (patch: Partial<LmsSyncConfig>) => void;
  onSyncFromUrl: (overrideConfig?: LmsSyncConfig) => Promise<{
    added: number;
    updated: number;
    skipped: number;
    error?: string;
  }>;
  onImportParsedEvents: (events: ParsedLmsEvent[]) => {
    added: number;
    updated: number;
    skipped: number;
  };
}

export const LmsSyncModal: React.FC<LmsSyncModalProps> = ({
  isOpen,
  config,
  isSyncing,
  onClose,
  onUpdateConfig,
  onSyncFromUrl,
  onImportParsedEvents,
}) => {
  const [urlInput, setUrlInput] = useState(config.icsUrl);
  const [excludeStartEvents, setExcludeStartEvents] = useState(config.excludeStartEvents);
  const [autoSyncOnLoad, setAutoSyncOnLoad] = useState(config.autoSyncOnLoad);
  const [presetTimeOverride, setPresetTimeOverride] = useState<LmsSyncConfig['presetTimeOverride']>(
    config.presetTimeOverride
  );
  const [resultBanner, setResultBanner] = useState<{
    ok: boolean;
    text: string;
  } | null>(null);

  const icsFileInputRef = useRef<HTMLInputElement | null>(null);

  React.useEffect(() => {
    if (!isOpen) return;
    setUrlInput(config.icsUrl);
    setExcludeStartEvents(config.excludeStartEvents);
    setAutoSyncOnLoad(config.autoSyncOnLoad);
    setPresetTimeOverride(config.presetTimeOverride);
    setResultBanner(null);
  }, [isOpen, config]);

  if (!isOpen) return null;

  const handleSyncSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setResultBanner(null);

    const nextConfig: LmsSyncConfig = {
      ...config,
      icsUrl: urlInput.trim(),
      excludeStartEvents,
      autoSyncOnLoad,
      presetTimeOverride,
    };
    onUpdateConfig(nextConfig);

    const res = await onSyncFromUrl(nextConfig);
    if (res.error) {
      setResultBanner({ ok: false, text: res.error });
    } else {
      setResultBanner({
        ok: true,
        text: `同期が完了しました（新規 ${res.added}件 · 更新 ${res.updated}件）。`,
      });
    }
  };

  const handleIcsFileUpload = async (file: File) => {
    setResultBanner(null);
    try {
      const text = await file.text();
      const parsed = parseIcsEvents(text);
      const filtered = excludeStartEvents
        ? parsed.filter((ev) => ev.eventKind !== 'open')
        : parsed;
      const summary = onImportParsedEvents(filtered);
      setResultBanner({
        ok: true,
        text: `${file.name} を読み込みました（新規 ${summary.added}件 · 更新 ${summary.updated}件）。`,
      });
    } catch (err: unknown) {
      setResultBanner({
        ok: false,
        text: err instanceof Error ? err.message : '.icsファイルの解析に失敗しました。',
      });
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="lms-sync-title"
    >
      <div className="w-full max-w-xl rounded-xl border border-slate-200 bg-white shadow-lg overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <h2 id="lms-sync-title" className="text-base font-semibold text-slate-900">
            Moodle LMS カレンダー連携（.ics同期）
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition-colors"
            aria-label="閉じる"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSyncSubmit} className="p-6 space-y-5 max-h-[82vh] overflow-y-auto">
          <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5 text-xs leading-relaxed text-slate-600 space-y-1">
            <div className="font-semibold text-slate-800">MoodleでのURL取得手順</div>
            <p>
              1. 大学LMSの「カレンダー」を開き、「カレンダーをエクスポート」をクリックします。
              <br />
              2. 「すべてのイベント」と期間を選択し、「カレンダーURLを取得」で発行されたURLを下に貼り付けます。
            </p>
          </div>

          {resultBanner && (
            <div
              className={`flex items-start gap-2.5 rounded-lg border px-3.5 py-2.5 text-xs ${
                resultBanner.ok
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                  : 'border-red-200 bg-red-50 text-red-700'
              }`}
            >
              {resultBanner.ok ? (
                <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
              ) : (
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              )}
              <span>{resultBanner.text}</span>
            </div>
          )}

          <div>
            <label htmlFor="lms-ics-url" className="block text-sm font-medium text-slate-700 mb-1.5">
              Moodle カレンダーエクスポート URL（.ics）
            </label>
            <input
              id="lms-ics-url"
              type="url"
              value={urlInput}
              onChange={(e) => setUrlInput(e.target.value)}
              placeholder="https://lms-nagoya.iput.ac.jp/calendar/export_execute.php?userid=...&authtoken=..."
              className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 font-mono text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
            />
            <p className="mt-1.5 text-xs text-slate-500">
              URLはこの端末のローカルストレージにのみ保存されます。同じ課題は重複登録されず、完了状態も保持されます。
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="lms-preset-time"
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                取得期間パラメータ
              </label>
              <select
                id="lms-preset-time"
                value={presetTimeOverride}
                onChange={(e) =>
                  setPresetTimeOverride(e.target.value as LmsSyncConfig['presetTimeOverride'])
                }
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
              >
                <option value="keep">URLの設定をそのまま使う</option>
                <option value="recentupcoming">最近・今後の課題 (recentupcoming)</option>
                <option value="monthnow">今月分 (monthnow)</option>
              </select>
            </div>

            <div className="flex flex-col justify-center space-y-2.5 pt-1">
              <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={excludeStartEvents}
                  onChange={(e) => setExcludeStartEvents(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-600"
                />
                <span>「受験可能期間の開始」を除外して締切のみ取得</span>
              </label>

              <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoSyncOnLoad}
                  onChange={(e) => setAutoSyncOnLoad(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-600"
                />
                <span>アプリ起動時に自動同期する</span>
              </label>
            </div>
          </div>

          {config.lastSyncedAt && (
            <div className="text-xs text-slate-500">
              最終同期日時:{' '}
              <span className="font-mono tabular-nums text-slate-700">
                {formatDeadlineJapanese(config.lastSyncedAt)}
              </span>
            </div>
          )}

          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-between border-t border-slate-200 pt-4">
            <div>
              <button
                type="button"
                onClick={() => icsFileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap"
              >
                <Upload className="h-3.5 w-3.5" />
                <span>.icsファイルから取り込む</span>
              </button>
              <input
                ref={icsFileInputRef}
                type="file"
                accept=".ics,text/calendar"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) handleIcsFileUpload(file);
                  e.target.value = '';
                }}
              />
            </div>

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap"
              >
                閉じる
              </button>
              <button
                type="submit"
                disabled={!urlInput.trim() || isSyncing}
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50 transition-colors whitespace-nowrap"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
                <span>{isSyncing ? '同期中...' : '設定を保存して今すぐ同期'}</span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
