import { useEffect, useState } from 'react';
import { AlertTriangle, Loader2, Sparkles } from 'lucide-react';
import { VexoraLogo } from '../ui/VexoraBrand';
import { MarkdownMessage } from './MarkdownMessage';
import { safeFetchJson } from '../../lib/safeFetchJson';

interface SharedChatData {
  token: string;
  title: string;
  createdAt: string;
  messages: Array<{
    role: 'user' | 'assistant';
    text: string;
    timestamp?: string;
    model?: string;
  }>;
}

export function PublicChatShareView({ token }: { token: string }) {
  const [data, setData] = useState<SharedChatData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      setError('');
      try {
        const res = await safeFetchJson<SharedChatData>(
          `/api/public/chat-share/${encodeURIComponent(token)}`
        );
        if (active) setData(res);
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : 'Shared conversation not found.');
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [token]);

  return (
    <div className="min-h-screen bg-[#080808] text-white">
      <header className="sticky top-0 z-10 border-b border-[#222222] bg-[#0B0B0B]/95 backdrop-blur-md">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <VexoraLogo />
          <a
            href="/"
            className="text-xs font-semibold px-3.5 py-2 rounded-lg bg-[#FFD000] text-[#080808] hover:bg-[#FFE047]"
          >
            Open VEXORA
          </a>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-4 sm:px-6 py-8">
        {loading && (
          <div className="flex flex-col items-center justify-center py-24 gap-3 text-neutral-400 text-sm">
            <Loader2 className="w-5 h-5 animate-spin text-[#FFD000]" />
            Loading shared conversation...
          </div>
        )}

        {!loading && error && (
          <div className="rounded-2xl border border-red-500/30 bg-red-500/10 p-6 flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-red-400 shrink-0 mt-0.5" />
            <div>
              <h1 className="font-display font-bold text-white">Unable to open conversation</h1>
              <p className="text-xs text-red-200 mt-1">{error}</p>
            </div>
          </div>
        )}

        {!loading && data && (
          <div className="space-y-6">
            <div className="pb-4 border-b border-[#222222]">
              <div className="inline-flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-wider text-[#FFD000] mb-1.5">
                <Sparkles className="w-3.5 h-3.5" />
                Shared VEXORA AI Conversation
              </div>
              <h1 className="font-display font-extrabold text-xl sm:text-2xl text-white">
                {data.title}
              </h1>
              <p className="text-xs text-neutral-500 mt-1 font-mono">
                Read-only snapshot · {new Date(data.createdAt).toLocaleString()}
              </p>
            </div>

            <div className="space-y-5">
              {data.messages.map((m, idx) => (
                <div
                  key={`${idx}_${m.role}`}
                  className={`flex flex-col gap-1 ${m.role === 'user' ? 'items-end' : 'items-start'}`}
                >
                  <div
                    className={`max-w-[92%] sm:max-w-[85%] rounded-2xl px-4 py-3 ${
                      m.role === 'user'
                        ? 'bg-[#FFD000] text-[#080808] text-sm font-medium whitespace-pre-wrap'
                        : 'bg-[#121212] border border-[#262626] w-full'
                    }`}
                  >
                    {m.role === 'user' ? m.text : <MarkdownMessage content={m.text} />}
                  </div>
                  {m.model && (
                    <span className="text-[10px] font-mono text-neutral-500 px-1">{m.model}</span>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
