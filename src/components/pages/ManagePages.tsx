import React, { useMemo, useState } from 'react';
import {
  Activity,
  Bell,
  Check,
  CheckCheck,
  Copy,
  ExternalLink,
  History,
  Link2,
  Lock,
  RotateCcw,
  Search,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import { useVexora } from '../../context/VexoraContext';
import { getAuthToken } from '../../lib/firebase';
import { formatBytes, formatTimestamp } from '../../types/vexora';
import { ConfirmModal, EmptyState, VaultImage } from '../ui/VexoraBrand';

export function TrashPage() {
  const {
    mediaItems,
    restoreMediaItem,
    permanentlyDeleteMediaItem,
    toast,
  } = useVexora();

  const [confirmEmpty, setConfirmEmpty] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const trashedItems = useMemo(() => mediaItems.filter((m) => m.isTrashed), [mediaItems]);
  const trashedBytes = trashedItems.reduce((sum, m) => sum + (m.sizeBytes || 0), 0);

  const targetItem = trashedItems.find((i) => i.id === confirmDeleteId) || null;

  const handleEmptyTrash = async () => {
    setBusy(true);
    try {
      for (const item of trashedItems) {
        await permanentlyDeleteMediaItem(item);
      }
      setConfirmEmpty(false);
      toast('Trash emptied permanently', 'success');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display font-extrabold text-2xl sm:text-3xl text-white tracking-tight">
            Trash
          </h1>
          <p className="text-sm text-neutral-400 mt-1">
            {trashedItems.length} item{trashedItems.length === 1 ? '' : 's'} ({formatBytes(trashedBytes)}) ready to restore or permanently remove.
          </p>
        </div>
        {trashedItems.length > 0 && (
          <button
            type="button"
            onClick={() => setConfirmEmpty(true)}
            disabled={busy}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-red-500/15 border border-red-500/40 text-red-300 text-sm font-bold hover:bg-red-500/25 cursor-pointer disabled:opacity-50"
          >
            <Trash2 className="w-4 h-4" />
            Empty Trash
          </button>
        )}
      </div>

      {trashedItems.length === 0 ? (
        <EmptyState
          icon={<Trash2 className="w-6 h-6" />}
          title="Trash is empty"
          description="Deleted files stay here so you can restore them anytime before permanently erasing them from your cloud vault."
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {trashedItems.map((item) => (
            <div key={item.id} className="rounded-2xl border border-[#292929] bg-[#151515] overflow-hidden flex flex-col">
              <div className="h-36 bg-[#0D0D0D] relative overflow-hidden">
                {item.category === 'image' || item.hasThumbnail ? (
                  <VaultImage
                    storageKey={item.storageKey}
                    hasThumbnail={item.hasThumbnail}
                    alt={item.name}
                    className="w-full h-full object-cover opacity-75"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-neutral-600 text-xs uppercase tracking-widest">
                    {item.extension || item.category}
                  </div>
                )}
              </div>
              <div className="p-4 flex-1 flex flex-col gap-3">
                <div className="min-w-0">
                  <div className="font-semibold text-sm text-white truncate">{item.name}</div>
                  <div className="text-xs text-neutral-400 mt-0.5">
                    {formatBytes(item.sizeBytes)} · Trashed {formatTimestamp(item.trashedAt)}
                  </div>
                </div>
                <div className="flex items-center gap-2 mt-auto">
                  <button
                    type="button"
                    onClick={() => void restoreMediaItem(item)}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-[#292929] text-xs font-semibold text-white hover:border-[#FFD000]/50 hover:text-[#FFD000] cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Restore
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(item.id)}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-red-500/30 text-xs font-semibold text-red-300 hover:bg-red-500/15 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Delete
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <ConfirmModal
        open={confirmEmpty}
        title="Empty Trash permanently?"
        message={`This will permanently erase ${trashedItems.length} file${trashedItems.length === 1 ? '' : 's'} (${formatBytes(trashedBytes)}) from your cloud vault. This action cannot be undone.`}
        confirmLabel={busy ? 'Deleting...' : 'Empty Trash'}
        danger
        onConfirm={handleEmptyTrash}
        onCancel={() => setConfirmEmpty(false)}
      />

      <ConfirmModal
        open={Boolean(targetItem)}
        title="Delete file permanently?"
        message={targetItem ? `"${targetItem.name}" will be erased from your cloud vault storage forever.` : ''}
        confirmLabel="Delete Forever"
        danger
        onConfirm={async () => {
          if (targetItem) await permanentlyDeleteMediaItem(targetItem);
          setConfirmDeleteId(null);
        }}
        onCancel={() => setConfirmDeleteId(null)}
      />
    </div>
  );
}

export function SharedLinksPage() {
  const { shareLinks, revokeShareLinkRecord, toast, logActivity } = useVexora();
  const [revokingId, setRevokingId] = useState<string | null>(null);

  const sorted = useMemo(
    () =>
      [...shareLinks].sort((a, b) => {
        const ta = (a.createdAt as { toMillis?: () => number } | undefined)?.toMillis?.() || 0;
        const tb = (b.createdAt as { toMillis?: () => number } | undefined)?.toMillis?.() || 0;
        return tb - ta;
      }),
    [shareLinks]
  );

  const buildUrl = (token: string) => `${window.location.origin}/?share=${encodeURIComponent(token)}`;

  const handleCopy = async (token: string) => {
    try {
      await navigator.clipboard.writeText(buildUrl(token));
      toast('Share link copied', 'success');
    } catch {
      toast('Could not copy link', 'error');
    }
  };

  const handleRevoke = async (linkId: string, token: string, targetName: string) => {
    setRevokingId(linkId);
    try {
      const authToken = await getAuthToken();
      await fetch(`/api/storage/share-token/${encodeURIComponent(token)}/revoke`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${authToken}` },
      });
      await revokeShareLinkRecord(linkId);
      await logActivity('Revoked Share Link', targetName, 'share');
      toast('Share link revoked', 'info');
    } catch {
      toast('Failed to revoke share link', 'error');
    } finally {
      setRevokingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display font-extrabold text-2xl sm:text-3xl text-white tracking-tight">
          Shared Links
        </h1>
        <p className="text-sm text-neutral-400 mt-1">
          Manage secure view/download URLs, password protection, expirations, and instant revocations.
        </p>
      </div>

      {sorted.length === 0 ? (
        <EmptyState
          icon={<Link2 className="w-6 h-6" />}
          title="No share links created"
          description="Open any file in your library and click Share to generate a token-protected public URL with optional password and expiration."
        />
      ) : (
        <div className="rounded-2xl border border-[#292929] bg-[#151515] overflow-hidden divide-y divide-[#242424]">
          {sorted.map((link) => {
            const expired = link.expiresAt ? new Date(link.expiresAt).getTime() < Date.now() : false;
            const status = link.revoked ? 'Revoked' : expired ? 'Expired' : 'Active';
            const statusCls = link.revoked
              ? 'bg-red-500/15 text-red-300 border-red-500/30'
              : expired
              ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
              : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30';

            return (
              <div key={link.id} className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-2.5 flex-wrap">
                    <span className="font-semibold text-sm text-white truncate">{link.targetName}</span>
                    <span className={`px-2 py-0.5 text-[11px] font-semibold rounded border ${statusCls}`}>
                      {status}
                    </span>
                    <span className="px-2 py-0.5 text-[11px] rounded border border-[#292929] bg-[#101010] text-neutral-300 capitalize">
                      {link.permission}
                    </span>
                    {link.hasPassword && (
                      <span className="inline-flex items-center gap-1 text-[11px] text-[#FFD000]">
                        <Lock className="w-3 h-3" /> Password
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-neutral-400 flex items-center gap-3 flex-wrap">
                    <span>Created {formatTimestamp(link.createdAt)}</span>
                    {link.expiresAt && <span>Expires {new Date(link.expiresAt).toLocaleDateString()}</span>}
                    <span>{link.downloadCount || 0} access{link.downloadCount === 1 ? '' : 'es'}</span>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {!link.revoked && !expired && (
                    <>
                      <button
                        type="button"
                        onClick={() => void handleCopy(link.token)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#292929] text-xs font-medium text-white hover:border-[#FFD000]/50 cursor-pointer"
                      >
                        <Copy className="w-3.5 h-3.5" />
                        Copy Link
                      </button>
                      <a
                        href={buildUrl(link.token)}
                        target="_blank"
                        rel="noreferrer"
                        className="p-1.5 rounded-lg border border-[#292929] text-neutral-300 hover:text-[#FFD000]"
                        title="Open link"
                      >
                        <ExternalLink className="w-4 h-4" />
                      </a>
                      <button
                        type="button"
                        disabled={revokingId === link.id}
                        onClick={() => void handleRevoke(link.id, link.token, link.targetName)}
                        className="px-3 py-1.5 rounded-lg border border-red-500/30 text-xs font-semibold text-red-300 hover:bg-red-500/15 cursor-pointer disabled:opacity-50"
                      >
                        Revoke
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function NotificationsPage() {
  const { notifications, markNotificationRead, markAllNotificationsRead, deleteNotification } = useVexora();

  const sorted = useMemo(
    () =>
      [...notifications].sort((a, b) => {
        const ta = (a.createdAt as { toMillis?: () => number } | undefined)?.toMillis?.() || 0;
        const tb = (b.createdAt as { toMillis?: () => number } | undefined)?.toMillis?.() || 0;
        return tb - ta;
      }),
    [notifications]
  );

  const unreadCount = sorted.filter((n) => !n.isRead).length;

  const handleDelete = async (id: string) => {
    await deleteNotification(id);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display font-extrabold text-2xl sm:text-3xl text-white tracking-tight">
            Notifications
          </h1>
          <p className="text-sm text-neutral-400 mt-1">
            {unreadCount} unread alert{unreadCount === 1 ? '' : 's'} across uploads, storage, backups, and AI studio.
          </p>
        </div>
        {unreadCount > 0 && (
          <button
            type="button"
            onClick={() => void markAllNotificationsRead()}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#FFD000] text-[#080808] text-sm font-bold hover:bg-[#FFDC40] cursor-pointer"
          >
            <CheckCheck className="w-4 h-4" />
            Mark All Read
          </button>
        )}
      </div>

      {sorted.length === 0 ? (
        <EmptyState
          icon={<Bell className="w-6 h-6" />}
          title="All caught up"
          description="Upload completions, duplicate checksum notices, backups, and security events appear here."
        />
      ) : (
        <div className="space-y-2.5">
          {sorted.map((n) => (
            <div
              key={n.id}
              className={`rounded-xl border p-4 flex items-start justify-between gap-4 transition-colors ${
                n.isRead
                  ? 'border-[#242424] bg-[#121212]'
                  : 'border-[#FFD000]/40 bg-[#171712]'
              }`}
            >
              <div className="flex items-start gap-3 min-w-0">
                <div
                  className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${
                    n.severity === 'error'
                      ? 'bg-red-500/15 text-red-400'
                      : n.severity === 'warning'
                      ? 'bg-amber-500/15 text-amber-300'
                      : n.severity === 'success'
                      ? 'bg-emerald-500/15 text-emerald-300'
                      : 'bg-[#FFD000]/15 text-[#FFD000]'
                  }`}
                >
                  {n.severity === 'error' || n.severity === 'warning' ? (
                    <ShieldAlert className="w-4 h-4" />
                  ) : (
                    <Bell className="w-4 h-4" />
                  )}
                </div>
                <div className="min-w-0">
                  <div className="font-semibold text-sm text-white">{n.title}</div>
                  <p className="text-xs text-neutral-300 mt-0.5 leading-relaxed">{n.message}</p>
                  <div className="text-[11px] text-neutral-500 mt-1.5 flex items-center gap-2 uppercase tracking-wider">
                    <span>{n.type}</span>
                    <span>•</span>
                    <span className="normal-case tracking-normal">{formatTimestamp(n.createdAt)}</span>
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                {!n.isRead && (
                  <button
                    type="button"
                    onClick={() => void markNotificationRead(n.id)}
                    title="Mark read"
                    className="p-2 rounded-lg border border-[#292929] text-neutral-300 hover:text-[#FFD000] cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void handleDelete(n.id)}
                  title="Delete notification"
                  className="p-2 rounded-lg border border-[#292929] text-neutral-400 hover:text-red-400 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function ActivityHistoryPage() {
  const { activityLogs } = useVexora();
  const [search, setSearch] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...activityLogs]
      .sort((a, b) => {
        const ta = (a.createdAt as { toMillis?: () => number } | undefined)?.toMillis?.() || 0;
        const tb = (b.createdAt as { toMillis?: () => number } | undefined)?.toMillis?.() || 0;
        return tb - ta;
      })
      .filter((log) => {
        if (!q) return true;
        return (
          log.action.toLowerCase().includes(q) ||
          log.targetName.toLowerCase().includes(q) ||
          log.targetType.toLowerCase().includes(q) ||
          (log.details || '').toLowerCase().includes(q)
        );
      });
  }, [activityLogs, search]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display font-extrabold text-2xl sm:text-3xl text-white tracking-tight">
            Activity History
          </h1>
          <p className="text-sm text-neutral-400 mt-1">
            Audit timeline of uploads, organization changes, shares, backups, and AI studio actions.
          </p>
        </div>
        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-neutral-500 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter activity..."
            className="w-full pl-9 pr-3 py-2 rounded-lg bg-[#151515] border border-[#292929] text-sm text-white placeholder:text-neutral-500 focus:outline-none focus:border-[#FFD000]"
          />
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<History className="w-6 h-6" />}
          title="No matching activity"
          description="Actions performed across your workspace are automatically logged here."
        />
      ) : (
        <div className="rounded-2xl border border-[#292929] bg-[#151515] overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-[#101010] text-[11px] uppercase tracking-wider text-neutral-500">
              <tr>
                <th className="px-5 py-3">Action</th>
                <th className="px-5 py-3">Target</th>
                <th className="px-5 py-3">Type</th>
                <th className="px-5 py-3">Details</th>
                <th className="px-5 py-3 text-right">Time</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#242424]">
              {filtered.map((log) => (
                <tr key={log.id} className="hover:bg-[#1B1B1B]">
                  <td className="px-5 py-3 font-medium text-white whitespace-nowrap">
                    <span className="inline-flex items-center gap-2">
                      <Activity className="w-3.5 h-3.5 text-[#FFD000]" />
                      {log.action}
                    </span>
                  </td>
                  <td className="px-5 py-3 text-neutral-200 max-w-[260px] truncate">{log.targetName}</td>
                  <td className="px-5 py-3 text-neutral-400 capitalize">{log.targetType}</td>
                  <td className="px-5 py-3 text-neutral-400 max-w-[260px] truncate">{log.details || '—'}</td>
                  <td className="px-5 py-3 text-right text-xs text-neutral-500 whitespace-nowrap">
                    {formatTimestamp(log.createdAt)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
