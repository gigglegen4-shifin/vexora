import React, { useEffect, useState } from 'react';
import { AlertCircle, Download, FileText, Loader2, Lock } from 'lucide-react';
import { VEXORA_BRAND, formatBytes } from '../types/vexora';
import { VexoraLogo } from './ui/VexoraBrand';

interface ShareMeta {
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  permission: 'view' | 'download';
  hasPassword: boolean;
  expiresAt: string | null;
}

export function PublicShareView({ token }: { token: string }) {
  const [meta, setMeta] = useState<ShareMeta | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [password, setPassword] = useState('');
  const [unlocking, setUnlocking] = useState(false);
  const [objectUrl, setObjectUrl] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    fetch(`/api/share/${encodeURIComponent(token)}`)
      .then(async (res) => {
        if (!res.ok) {
          const data = (await res.json().catch(() => ({}))) as { error?: string };
          throw new Error(data.error || 'Share link not available.');
        }
        return (await res.json()) as ShareMeta;
      })
      .then((data) => {
        if (active) setMeta(data);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Unable to load share.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [token]);

  useEffect(() => {
    return () => {
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [objectUrl]);

  const fetchSharedFile = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!meta) return;
    setUnlocking(true);
    setError('');
    try {
      const res = await fetch(`/api/share/${encodeURIComponent(token)}/download`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(data.error || 'Could not retrieve file.');
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      setObjectUrl(url);

      if (meta.permission === 'download') {
        const a = document.createElement('a');
        a.href = url;
        a.download = meta.fileName;
        a.click();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Access denied.');
    } finally {
      setUnlocking(false);
    }
  };

  // Never render SVG or HTML inline for security
  const safeInlinePreview =
    meta &&
    (meta.mimeType.startsWith('video/') ||
      meta.mimeType.startsWith('audio/') ||
      (meta.mimeType.startsWith('image/') && meta.mimeType !== 'image/svg+xml') ||
      meta.mimeType === 'application/pdf');

  return (
    <div className="min-h-screen bg-[#080808] text-white flex flex-col items-center justify-center p-6">
      <div className="w-full max-w-2xl rounded-2xl border border-[#292929] bg-[#151515] p-6 sm:p-8 shadow-2xl space-y-6">
        <div className="flex items-center justify-between gap-4 border-b border-[#242424] pb-4">
          <VexoraLogo />
          <a
            href="/"
            className="text-xs font-medium text-neutral-400 hover:text-[#FFD000]"
          >
            Open VEXORA
          </a>
        </div>

        {loading ? (
          <div className="py-12 flex flex-col items-center gap-3 text-neutral-400">
            <Loader2 className="w-6 h-6 animate-spin text-[#FFD000]" />
            <span className="text-sm">Verifying shared link...</span>
          </div>
        ) : !meta ? (
          <div className="py-10 text-center space-y-3">
            <AlertCircle className="w-8 h-8 text-red-400 mx-auto" />
            <h1 className="font-display font-bold text-xl">Share Unavailable</h1>
            <p className="text-sm text-neutral-400">{error}</p>
          </div>
        ) : (
          <div className="space-y-5">
            <div className="flex items-start gap-3">
              <div className="w-11 h-11 rounded-xl bg-[#FFD000]/15 text-[#FFD000] flex items-center justify-center shrink-0">
                <FileText className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h1 className="font-display font-bold text-lg text-white break-words">
                  {meta.fileName}
                </h1>
                <p className="text-xs text-neutral-400 mt-1">
                  {formatBytes(meta.sizeBytes)} · {meta.mimeType} ·{' '}
                  {meta.permission === 'download' ? 'View & Download' : 'View Only'}
                  {meta.expiresAt ? ` · Expires ${new Date(meta.expiresAt).toLocaleDateString()}` : ''}
                </p>
              </div>
            </div>

            {error && (
              <div className="rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-300">
                {error}
              </div>
            )}

            {!objectUrl && (
              <form onSubmit={fetchSharedFile} className="space-y-3">
                {meta.hasPassword && (
                  <div className="space-y-1.5">
                    <label className="text-xs uppercase tracking-wider text-neutral-400 flex items-center gap-1.5">
                      <Lock className="w-3.5 h-3.5 text-[#FFD000]" />
                      Password Required
                    </label>
                    <input
                      type="password"
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter share password"
                      className="w-full px-3.5 py-2.5 rounded-lg bg-[#0D0D0D] border border-[#292929] text-sm text-white focus:outline-none focus:border-[#FFD000]"
                    />
                  </div>
                )}
                <button
                  type="submit"
                  disabled={unlocking}
                  className="inline-flex items-center justify-center gap-2 w-full sm:w-auto px-5 py-2.5 rounded-lg bg-[#FFD000] text-[#080808] text-sm font-bold hover:bg-[#FFDC40] disabled:opacity-60 cursor-pointer"
                >
                  {unlocking ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Download className="w-4 h-4" />
                  )}
                  {meta.permission === 'download' ? 'Download File' : 'Open Preview'}
                </button>
              </form>
            )}

            {objectUrl && (
              <div className="space-y-4">
                {safeInlinePreview ? (
                  meta.mimeType.startsWith('image/') ? (
                    <img
                      src={objectUrl}
                      alt={meta.fileName}
                      className="w-full max-h-[60vh] object-contain rounded-xl bg-black border border-[#242424]"
                    />
                  ) : meta.mimeType.startsWith('video/') ? (
                    <video
                      src={objectUrl}
                      controls
                      className="w-full max-h-[60vh] rounded-xl bg-black border border-[#242424]"
                    />
                  ) : meta.mimeType.startsWith('audio/') ? (
                    <audio src={objectUrl} controls className="w-full" />
                  ) : (
                    <iframe
                      src={objectUrl}
                      title={meta.fileName}
                      sandbox="allow-scripts"
                      className="w-full h-[60vh] rounded-xl bg-white border border-[#242424]"
                    />
                  )
                ) : (
                  <div className="p-6 rounded-xl bg-[#0D0D0D] border border-[#242424] text-center text-sm text-neutral-300">
                    File unlocked and ready. Use the download button below to save it locally.
                  </div>
                )}

                {meta.permission === 'download' && (
                  <a
                    href={objectUrl}
                    download={meta.fileName}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-[#FFD000]/40 text-[#FFD000] text-sm font-semibold hover:bg-[#FFD000]/10"
                  >
                    <Download className="w-4 h-4" />
                    Download Again
                  </a>
                )}
              </div>
            )}
          </div>
        )}

        <div className="pt-3 border-t border-[#242424] text-center text-[11px] text-neutral-500">
          {VEXORA_BRAND.fullName} — {VEXORA_BRAND.tagline}
        </div>
      </div>
    </div>
  );
}
