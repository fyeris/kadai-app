import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Content } from '@google/genai';
import { createServer as createViteServer } from 'vite';
import { parseIcsEvents } from './src/lib/icsParser.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

interface IncomingChatMessage {
  role: 'user' | 'model';
  text: string;
}

interface ChatRequestBody {
  messages?: IncomingChatMessage[];
  rolePreset?: string;
  speedMode?: 'standard' | 'fast';
  assignmentsSummary?: string;
}

const ROLE_INSTRUCTIONS: Record<string, string> = {
  planner:
    'あなたは大学生のための課題スケジュール参謀です。登録された課題の締切・優先度・所要時間を踏まえ、現実的で実行しやすい優先順位付けや作業分割、提出漏れ防止のアクションを簡潔かつ具体的に提案してください。日本語で丁寧に回答してください。',
  writing:
    'あなたは大学レポート・論文作成の構成コーチです。課題のテーマや要件から、論理的なアウトライン構成、必要な文献調査の観点、提出前のセルフチェック項目を明確に示してください。日本語で分かりやすく回答してください。',
  tutor:
    'あなたは大学講義の学習チューターです。専門用語や数式・アルゴリズム・概念を直感的に噛み砕いて説明し、学生が自力で課題を解き進められるように段階的なヒントと理解確認のポイントを提示してください。日本語で回答してください。',
};

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function isDisallowedHostname(hostname: string): boolean {
  const host = hostname.toLowerCase();
  if (
    host === 'localhost' ||
    host === '0.0.0.0' ||
    host === '::1' ||
    host.endsWith('.local') ||
    host.endsWith('.internal')
  ) {
    return true;
  }
  if (/^127\./.test(host) || /^10\./.test(host) || /^192\.168\./.test(host) || /^169\.254\./.test(host)) {
    return true;
  }
  const match172 = /^172\.(\d+)\./.exec(host);
  if (match172) {
    const second = Number(match172[1]);
    if (second >= 16 && second <= 31) return true;
  }
  return false;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.post('/api/lms/sync-ics', async (req, res) => {
    try {
      const body = (req.body || {}) as {
        url?: string;
        excludeStartEvents?: boolean;
        presetTimeOverride?: 'keep' | 'recentupcoming' | 'monthnow';
      };

      const rawUrl = typeof body.url === 'string' ? body.url.trim() : '';
      if (!rawUrl) {
        res.status(400).json({ error: 'Moodle カレンダーURL（.ics）を入力してください。' });
        return;
      }

      let parsedUrl: URL;
      try {
        parsedUrl = new URL(rawUrl);
      } catch {
        res.status(400).json({ error: '有効なURL形式ではありません。' });
        return;
      }

      if (parsedUrl.protocol !== 'https:') {
        res.status(400).json({ error: 'セキュリティのため https:// で始まるURLのみ指定できます。' });
        return;
      }

      if (isDisallowedHostname(parsedUrl.hostname)) {
        res.status(400).json({ error: '指定されたホストへのアクセスは許可されていません。' });
        return;
      }

      if (
        (body.presetTimeOverride === 'recentupcoming' || body.presetTimeOverride === 'monthnow') &&
        parsedUrl.pathname.includes('export_execute.php')
      ) {
        parsedUrl.searchParams.set('preset_time', body.presetTimeOverride);
      }

      const upstream = await fetch(parsedUrl.toString(), {
        method: 'GET',
        headers: {
          Accept: 'text/calendar, text/plain;q=0.9, */*;q=0.8',
          'User-Agent': 'CampusVault-LMS-Sync/1.0',
        },
        signal: AbortSignal.timeout(12000),
      });

      if (!upstream.ok) {
        res.status(502).json({
          error: `LMSサーバーから応答エラーが返されました (HTTP ${upstream.status})。カレンダーURLと認証トークンを確認してください。`,
        });
        return;
      }

      const icsText = await upstream.text();
      if (icsText.length > 2 * 1024 * 1024) {
        res.status(413).json({ error: 'カレンダーデータが大きすぎます（2MB上限）。' });
        return;
      }

      if (!icsText.includes('BEGIN:VCALENDAR')) {
        res.status(422).json({
          error: '取得したデータがiCalendar (.ics) 形式ではありません。Moodleの「カレンダーをエクスポート」から取得したURLか確認してください。',
        });
        return;
      }

      const parsedEvents = parseIcsEvents(icsText);
      const excludeStart = body.excludeStartEvents !== false;
      const filtered = excludeStart
        ? parsedEvents.filter((ev) => ev.eventKind !== 'open')
        : parsedEvents;

      res.json({
        events: filtered,
        totalParsed: parsedEvents.length,
        filteredCount: filtered.length,
      });
    } catch (error: unknown) {
      const message =
        error instanceof Error ? error.message : 'LMSカレンダーの取得に失敗しました。';
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/chat', async (req, res) => {
    try {
      const body = (req.body || {}) as ChatRequestBody;
      const messages = Array.isArray(body.messages) ? body.messages : [];

      if (messages.length === 0) {
        res.status(400).json({ error: 'メッセージを入力してください。' });
        return;
      }

      const lastMessage = messages[messages.length - 1];
      if (!lastMessage || lastMessage.role !== 'user' || !lastMessage.text?.trim()) {
        res.status(400).json({ error: '有効なユーザーメッセージが必要です。' });
        return;
      }

      const ai = getGeminiClient();
      const model =
        body.speedMode === 'fast' ? 'gemini-3.1-flash-lite' : 'gemini-4-hydrogen';

      const baseInstruction =
        ROLE_INSTRUCTIONS[body.rolePreset || 'planner'] || ROLE_INSTRUCTIONS.planner;
      const contextBlock =
        typeof body.assignmentsSummary === 'string' && body.assignmentsSummary.trim()
          ? `\n\n【現在アプリに登録されている課題状況】\n${body.assignmentsSummary.trim()}`
          : '';
      const systemInstruction = `${baseInstruction}${contextBlock}`;

      const history: Content[] = messages.slice(0, -1).map((m) => ({
        role: m.role === 'model' ? 'model' : 'user',
        parts: [{ text: String(m.text || '') }],
      }));

      const chat = ai.chats.create({
        model,
        config: {
          systemInstruction,
        },
        history,
      });

      const response = await chat.sendMessage({
        message: lastMessage.text.trim(),
      });

      res.json({
        reply: response.text ?? '',
        model,
      });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Gemini API call failed';
      const status =
        message.includes('GEMINI_API_KEY')
          ? 500
          : message.includes('PERMISSION_DENIED') || message.includes('403')
          ? 403
          : message.includes('RESOURCE_EXHAUSTED') || message.includes('429')
          ? 429
          : 500;
      res.status(status).json({ error: message });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`CampusVault server listening on http://localhost:${PORT}`);
  });
}

startServer();
