import { useState } from 'react';
import { Check, Copy, Link2, Lock, X } from 'lucide-react';
import { useVexora } from '../../context/VexoraContext';
import { getAuthToken } from '../../lib/firebase';
import { getFirebaseFileUrl, isFirebaseStorageKey } from '../../lib/cloudStorage';
import { MediaItem } from '../../types/vexora';

export function ShareModal({ item, onClose }: { item: MediaItem | null; onClose: () => void }) {
  const { isAuthenticated, profile, recordShareLink, logActivity, addNotification, toast } = useVexora();
  const [permission, setPermission] = useState<'view' | 'download'>(
    profile?.defaultSharePermission || 'download'
  );
  const [password, setPassword] = useState('');
  const [expiryDays, setExpiryDays] = useState('7');
  const [busy, setBusy] = useState(false);
  const [createdUrl, setCreatedUrl] = useState('');
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState('');

  if (!item) return null;

  const handleCreate = async () => {
    if (!isAuthenticated) return;
    setBusy(true);
    setError('');
    try {
      if (isFirebaseStorageKey(item.storageKey)) {
        const directUrl = item.downloadUrl || (await getFirebaseFileUrl(item.storageKey, false));
        setCreatedUrl(directUrl);
        await logActivity('Copied Cloud Link', item.name, item.category, 'firebase_storage');
        toast('Cloud download link ready', 'success');
        return;
      }
      const token = await getAuthToken();
      const fileId = item.storageKey.split('/').pop() || '';
      const expiresAt =
        expiryDays === 'never'
          ? ''
          : new Date(Date.now() + Number(expiryDays) * 24 * 60 * 60 * 1000).toISOString();

      const res = await fetch('/api/storage/share-token', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          fileId,
          fileName: item.name,
          mimeType: item.mimeType,
          sizeBytes: item.sizeBytes,
          permission,
          password: password.trim() || undefined,
          expiresAt: expiresAt || undefined,
        }),
      });
      const json = (await res.json()) as { token?: string; hasPassword?: boolean; error?: string };
      if (!res.ok || !json.token) {
        throw new Error(json.error || 'Failed to generate share link.');
      }

      await recordShareLink({
        targetId: item.id,
        targetType: 'file',
        targetName: item.name.slice(0, 240),
        token: json.token,
        permission,
        hasPassword: Boolean(json.hasPassword),
        expiresAt,
        revoked: false,
        downloadCount: 0,
      });

      const url = `${window.location.origin}/?share=${encodeURIComponent(json.token)}`;
      setCreatedUrl(url);
      await logActivity('Created Share Link', item.name, item.category, permission);
      await addNotification('File shared', `Secure share link created for ${item.name}.`, 'share', 'success');
      toast('Share link created', 'success');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create share link.');
    } finally {
      setBusy(false);
    }
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(createdUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      toast('Copy failed; select the URL manually.', 'warning');
    }
  };

  return (
    <div
      className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-2xl border border-[#292929] bg-[#151515] p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 mb-5">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-9 h-9 rounded-lg bg-[#FFD000]/10 border border-[#FFD000]/30 flex items-center justify-center text-[#FFD000] shrink-0">
              <Link2 className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <h3 className="font-display font-bold text-base text-white">Share File</h3>
              <p className="text-xs text-neutral-400 truncate">{item.name}</p>
            </div>
          </div>
          <button type="button" onClick={onClose} aria-label="Close share dialog" className="text-neutral-400 hover:text-white cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        {createdUrl ? (
          <div className="space-y-4">
            <p className="text-xs text-neutral-300">
              Your protected share link is ready. You can revoke it anytime from Shared Links.
            </p>
            <div className="flex items-center gap-2 p-2 rounded-xl bg-[#0D0D0D] border border-[#292929]">
              <input
                type="text"
                readOnly
                value={createdUrl}
                className="flex-1 bg-transparent text-xs font-mono text-white px-2 focus:outline-none"
              />
              <button
                type="button"
                onClick={handleCopy}
                className="px-3 py-1.5 rounded-lg bg-[#FFD000] text-[#080808] text-xs font-bold inline-flex items-center gap-1 cursor-pointer shrink-0"
              >
                {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                {copied ? 'Copied' : 'Copy'}
              </button>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="w-full py-2.5 rounded-lg border border-[#292929] text-sm font-medium text-white hover:bg-[#1E1E1E] cursor-pointer"
            >
              Done
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-neutral-300 mb-1.5">Permission</label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setPermission('view')}
                  className={`py-2 px-3 rounded-lg border text-xs font-semibold cursor-pointer ${
                    permission === 'view'
                      ? 'bg-[#FFD000] text-[#080808] border-[#FFD000]'
                      : 'bg-[#101010] text-neutral-300 border-[#292929]'
                  }`}
                >
                  View Only
                </button>
                <button
                  type="button"
                  onClick={() => setPermission('download')}
                  className={`py-2 px-3 rounded-lg border text-xs font-semibold cursor-pointer ${
                    permission === 'download'
                      ? 'bg-[#FFD000] text-[#080808] border-[#FFD000]'
                      : 'bg-[#101010] text-neutral-300 border-[#292929]'
                  }`}
                >
                  Allow Download
                </button>
              </div>
            </div>

            <div>
              <label htmlFor="share-expiry" className="block text-xs font-medium text-neutral-300 mb-1.5">
                Link Expiration
              </label>
              <select
                id="share-expiry"
                value={expiryDays}
                onChange={(e) => setExpiryDays(e.target.value)}
                className="w-full rounded-lg bg-[#0D0D0D] border border-[#292929] px-3 py-2.5 text-sm text-white focus:outline-none focus:border-[#FFD000]"
              >
                <option value="1">Expires in 24 hours</option>
                <option value="7">Expires in 7 days</option>
                <option value="30">Expires in 30 days</option>
                <option value="never">No expiration</option>
              </select>
            </div>

            <div>
              <label htmlFor="share-pass" className="block text-xs font-medium text-neutral-300 mb-1.5 inline-flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5 text-[#FFD000]" />
                Password Protection (optional)
              </label>
              <input
                id="share-pass"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Leave blank for link-only access"
                className="w-full rounded-lg bg-[#0D0D0D] border border-[#292929] px-3 py-2.5 text-sm text-white focus:outline-none focus:border-[#FFD000]"
              />
            </div>

            {error && (
              <p className="text-xs text-red-400 bg-red-500/10 border border-red-500/30 rounded-lg p-2.5">
                {error}
              </p>
            )}

            <button
              type="button"
              onClick={handleCreate}
              disabled={busy}
              className="w-full py-3 rounded-lg bg-[#FFD000] text-[#080808] text-sm font-bold hover:bg-[#FFDC40] transition-colors cursor-pointer disabled:opacity-60"
            >
              {busy ? 'Generating…' : 'Generate Share Link'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
