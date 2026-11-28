import React from 'react';
import { BellRing, CheckCircle2, AlertCircle, Info, X } from 'lucide-react';
import { AppNotification } from '../types/assignment';

interface ToastStackProps {
  toasts: AppNotification[];
  onDismiss: (id: string) => void;
  onSelectNotification: (notification: AppNotification) => void;
}

export const ToastStack: React.FC<ToastStackProps> = ({
  toasts,
  onDismiss,
  onSelectNotification,
}) => {
  if (toasts.length === 0) return null;

  return (
    <div
      className="fixed bottom-4 right-4 z-50 flex w-full max-w-sm flex-col gap-2.5 pointer-events-none px-4 sm:px-0"
      aria-live="polite"
    >
      {toasts.map((toast) => {
        const icon =
          toast.kind === 'completed' ? (
            <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
          ) : toast.kind === 'deadline' ? (
            <BellRing className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
          ) : toast.kind === 'incomplete' ? (
            <AlertCircle className="h-4 w-4 text-red-600 shrink-0 mt-0.5" />
          ) : (
            <Info className="h-4 w-4 text-blue-600 shrink-0 mt-0.5" />
          );

        return (
          <div
            key={toast.id}
            className="pointer-events-auto flex items-start gap-3 rounded-xl border border-slate-200 bg-white p-3.5 shadow-md transition-all duration-150"
          >
            {icon}
            <button
              type="button"
              onClick={() => onSelectNotification(toast)}
              className="flex-1 text-left focus-visible:outline-none"
            >
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
                <span>{toast.title}</span>
                {toast.pushedToOS && (
                  <span className="font-normal text-slate-500">· OS通知送信済</span>
                )}
              </div>
              <p className="mt-1 text-xs leading-relaxed text-slate-600">{toast.message}</p>
            </button>
            <button
              type="button"
              onClick={() => onDismiss(toast.id)}
              className="flex h-6 w-6 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition-colors shrink-0"
              aria-label="通知を閉じる"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
};
