import React, { useEffect, useMemo, useRef, useState } from 'react';
import { RotateCcw, Send, MessageSquare } from 'lucide-react';
import { Assignment, ChatMessage, ChatRolePreset } from '../types/assignment';
import {
  formatDeadlineJapanese,
  formatRelativeCountdown,
  isAssignmentOverdue,
} from '../lib/notifications';

interface ChatAssistantViewProps {
  assignments: Assignment[];
  nowMs: number;
}

const ROLE_OPTIONS: { key: ChatRolePreset; label: string; description: string }[] = [
  {
    key: 'planner',
    label: '課題スケジュール参謀',
    description: '締切と優先度をもとに、今やるべき順番と作業分割を提案します。',
  },
  {
    key: 'writing',
    label: 'レポート構成コーチ',
    description: '課題テーマのアウトライン設計や提出前チェックを支援します。',
  },
  {
    key: 'tutor',
    label: '講義チューター',
    description: '専門概念や演習課題の解法アプローチを段階的に解説します。',
  },
];

const QUICK_PROMPTS: string[] = [
  '未完了課題の優先度と締切を見て、今日やるべき順番を提案して',
  '期限が近い課題の進め方を3ステップに分解して',
  'レポート提出前のチェックリストを作って',
];

const CHAT_STORAGE_KEY = 'campusvault_chat_history_v1';

export const ChatAssistantView: React.FC<ChatAssistantViewProps> = ({
  assignments,
  nowMs,
}) => {
  const [messages, setMessages] = useState<ChatMessage[]>(() => {
    try {
      const saved = localStorage.getItem(CHAT_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // Ignore storage error
    }
    return [];
  });
  const [rolePreset, setRolePreset] = useState<ChatRolePreset>('planner');
  const [speedMode, setSpeedMode] = useState<'standard' | 'fast'>('standard');
  const [shareAssignments, setShareAssignments] = useState(true);
  const [input, setInput] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const threadEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(CHAT_STORAGE_KEY, JSON.stringify(messages.slice(-40)));
    } catch {
      // Ignore storage error
    }
  }, [messages]);

  useEffect(() => {
    threadEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isSending]);

  const assignmentsSummary = useMemo(() => {
    if (!shareAssignments) return '';
    const pending = assignments
      .filter((a) => a.status === 'pending')
      .sort((a, b) => new Date(a.dueAt).getTime() - new Date(b.dueAt).getTime());

    if (pending.length === 0) {
      return '未完了の課題は現在0件です。';
    }

    const priorityLabel = { high: '高', medium: '中', low: '低' } as const;

    return pending
      .slice(0, 15)
      .map((a, idx) => {
        const overdue = isAssignmentOverdue(a, nowMs) ? '【期限超過】' : '';
        return `${idx + 1}. ${overdue}「${a.title}」 (科目: ${a.course}, 優先度: ${
          priorityLabel[a.priority]
        }, 期限: ${formatDeadlineJapanese(a.dueAt)} / ${formatRelativeCountdown(
          a.dueAt,
          a.status,
          nowMs
        )}, 提出先: ${a.submissionTarget})`;
      })
      .join('\n');
  }, [assignments, shareAssignments, nowMs]);

  const sendMessage = async (textToSend?: string) => {
    const trimmed = (textToSend ?? input).trim();
    if (!trimmed || isSending) return;

    setError(null);
    const userMsg: ChatMessage = {
      id: `msg-${Date.now()}-u`,
      role: 'user',
      text: trimmed,
      createdAt: new Date().toISOString(),
    };

    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    if (!textToSend) setInput('');
    setIsSending(true);

    try {
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: nextHistory.map((m) => ({ role: m.role, text: m.text })),
          rolePreset,
          speedMode,
          assignmentsSummary,
        }),
      });

      const data = (await response.json()) as { reply?: string; model?: string; error?: string };

      if (!response.ok) {
        throw new Error(data.error || `リクエストに失敗しました (${response.status})`);
      }

      const modelMsg: ChatMessage = {
        id: `msg-${Date.now()}-m`,
        role: 'model',
        text: data.reply || '応答を取得できませんでした。',
        createdAt: new Date().toISOString(),
        model: data.model,
      };
      setMessages((prev) => [...prev, modelMsg]);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : '通信エラーが発生しました。';
      setError(msg);
    } finally {
      setIsSending(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  };

  const activeRoleInfo = ROLE_OPTIONS.find((r) => r.key === rolePreset) || ROLE_OPTIONS[0];

  return (
    <div className="flex flex-col gap-5 h-[calc(100vh-9.5rem)] min-h-[520px]">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">AI 学習・課題相談チャット</h2>
          <p className="mt-1 text-sm text-slate-500">{activeRoleInfo.description}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="inline-flex rounded-lg bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => setSpeedMode('standard')}
              className={`rounded-md px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                speedMode === 'standard'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              標準 (Hydrogen)
            </button>
            <button
              type="button"
              onClick={() => setSpeedMode('fast')}
              className={`rounded-md px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                speedMode === 'fast'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              高速 (Flash Lite)
            </button>
          </div>

          {messages.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setMessages([]);
                setError(null);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-50 transition-colors whitespace-nowrap"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              会話をリセット
            </button>
          )}
        </div>
      </div>

      {/* Role Presets & Context Toggle */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between rounded-xl border border-slate-200 bg-white px-4 py-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs font-medium text-slate-500 mr-1">役割設定:</span>
          {ROLE_OPTIONS.map((role) => (
            <button
              key={role.key}
              type="button"
              onClick={() => setRolePreset(role.key)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                rolePreset === role.key
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200/70'
              }`}
            >
              {role.label}
            </button>
          ))}
        </div>

        <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer shrink-0">
          <input
            type="checkbox"
            checked={shareAssignments}
            onChange={(e) => setShareAssignments(e.target.checked)}
            className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-600"
          />
          <span>ストレージ内の未完了課題をコンテキストに含める</span>
        </label>
      </div>

      {/* Scrollable Thread */}
      <div className="flex-1 min-h-0 flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {messages.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center text-center max-w-lg mx-auto py-8">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-700">
                <MessageSquare className="h-5 w-5" />
              </div>
              <h3 className="mt-4 text-sm font-semibold text-slate-900">
                課題の進め方や優先順位を相談できます
              </h3>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-500">
                上の役割を切り替えて、スケジュール作成・レポート構成・講義内容の質問などを複数ターンで対話できます。
              </p>

              <div className="mt-5 flex flex-col gap-2 w-full">
                {QUICK_PROMPTS.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => sendMessage(prompt)}
                    className="rounded-lg border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-left text-xs font-medium text-slate-700 hover:border-blue-300 hover:bg-blue-50/50 hover:text-blue-800 transition-colors"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((msg) => {
              const isUser = msg.role === 'user';
              return (
                <div
                  key={msg.id}
                  className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
                >
                  <div className="mb-1 flex items-center gap-2 text-xs text-slate-400">
                    <span>{isUser ? 'あなた' : 'Gemini アシスタント'}</span>
                    {msg.model && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono">{msg.model}</span>
                      </>
                    )}
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">
                      {new Date(msg.createdAt).toLocaleTimeString('ja-JP', {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  </div>
                  <div
                    className={`max-w-[85%] rounded-xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                      isUser
                        ? 'bg-slate-900 text-white'
                        : 'border border-slate-200 bg-slate-50 text-slate-800'
                    }`}
                  >
                    {msg.text}
                  </div>
                </div>
              );
            })
          )}

          {isSending && (
            <div className="flex flex-col items-start">
              <div className="mb-1 text-xs text-slate-400">Gemini アシスタント</div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-500">
                回答を作成しています...
              </div>
            </div>
          )}

          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700">
              {error}
            </div>
          )}

          <div ref={threadEndRef} />
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendMessage();
          }}
          className="border-t border-slate-200 bg-slate-50/70 p-3 flex items-end gap-2.5"
        >
          <textarea
            rows={2}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="課題の進め方やレポートの相談を入力（Enterで送信 / Shift+Enterで改行）"
            className="flex-1 resize-none rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
          />
          <button
            type="submit"
            disabled={!input.trim() || isSending}
            className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-blue-600 px-4 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0"
          >
            <Send className="h-3.5 w-3.5" />
            <span>送信</span>
          </button>
        </form>
      </div>
    </div>
  );
};
