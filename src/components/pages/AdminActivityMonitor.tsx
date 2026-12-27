import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Download,
  ExternalLink,
  Eye,
  FileText,
  Folder,
  Globe,
  Link2,
  Loader2,
  Lock,
  Mail,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { collection, getDocs, limit, query } from 'firebase/firestore';
import { useVexora } from '../../context/VexoraContext';
import { db, getAuthToken } from '../../lib/firebase';
import { deleteFirebaseStoredObject, isFirebaseStorageKey } from '../../lib/cloudStorage';
import {
  ActivityLog,
  AiGeneration,
  Collection,
  Folder as FolderType,
  MediaItem,
  Prompt,
  UserProfile,
  detectMediaCategory,
  formatBytes,
  formatTimestamp,
} from '../../types/vexora';
import { VaultImage } from '../ui/VexoraBrand';

interface ServerVaultFile {
  fileId: string;
  ownerId: string;
  storageKey: string;
  fileName: string;
  mimeType: string;
  extension: string;
  sizeBytes: number;
  sha256: string;
  hasThumbnail: boolean;
  completedAt: string;
}

interface ServerShareEntry {
  token: string;
  ownerId: string;
  fileId: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  permission: 'view' | 'download';
  hasPassword: boolean;
  expiresAt: string | null;
  revoked: boolean;
  downloadCount: number;
  createdAt: string;
}

interface ContactMsgRecord {
  id: string;
  ownerId: string;
  name: string;
  email: string;
  subject?: string;
  service?: string;
  message: string;
  createdAt?: unknown;
}

type MonitorTab = 'accounts' | 'files' | 'activity' | 'prompts' | 'shares';

interface AdminActivityMonitorProps {
  accountsSlot: React.ReactNode;
}

export function AdminActivityMonitor({ accountsSlot }: AdminActivityMonitorProps) {
  const { authMode, isAdmin, getFileUrl, toast } = useVexora();

  const [tab, setTab] = useState<MonitorTab>('files');
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState('');
  const [ownerFilter, setOwnerFilter] = useState('all');

  const [vaultFiles, setVaultFiles] = useState<ServerVaultFile[]>([]);
  const [shares, setShares] = useState<ServerShareEntry[]>([]);
  const [usersMap, setUsersMap] = useState<Map<string, UserProfile>>(new Map());
  const [mediaRows, setMediaRows] = useState<MediaItem[]>([]);
  const [activityRows, setActivityRows] = useState<ActivityLog[]>([]);
  const [aiRows, setAiRows] = useState<AiGeneration[]>([]);
  const [promptRows, setPromptRows] = useState<Prompt[]>([]);
  const [folderRows, setFolderRows] = useState<FolderType[]>([]);
  const [collectionRows, setCollectionRows] = useState<Collection[]>([]);
  const [contactRows, setContactRows] = useState<ContactMsgRecord[]>([]);

  const [previewFile, setPreviewFile] = useState<{
    name: string;
    mimeType: string;
    storageKey: string;
    ownerId: string;
    sizeBytes: number;
  } | null>(null);

  const loadOverview = useCallback(async () => {
    if (!isAdmin) return;
    setLoading(true);
    try {
      const token = await getAuthToken();
      const res = await fetch('/api/admin/overview', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(err.error || 'Could not load admin overview.');
      }
      const data = (await res.json()) as {
        vaultFiles: ServerVaultFile[];
        shares: ServerShareEntry[];
        ownerWorkspace: {
          profile?: UserProfile;
          mediaItems?: MediaItem[];
          folders?: FolderType[];
          collections?: Collection[];
          prompts?: Prompt[];
          activityLogs?: ActivityLog[];
          aiGenerations?: AiGeneration[];
          contactMessages?: ContactMsgRecord[];
        };
      };

      setVaultFiles(data.vaultFiles || []);
      setShares(data.shares || []);

      const nextUsers = new Map<string, UserProfile>();
      if (data.ownerWorkspace?.profile?.uid) {
        nextUsers.set(data.ownerWorkspace.profile.uid, data.ownerWorkspace.profile);
      }

      if (authMode === 'firebase') {
        // Admin signed in via Google: fetch ALL users' Firestore collections (authorized by isAdmin() rules)
        const [uSnap, mSnap, aSnap, aiSnap, pSnap, fSnap, cSnap, msgSnap] = await Promise.all([
          getDocs(query(collection(db, 'userProfiles'), limit(150))),
          getDocs(query(collection(db, 'mediaItems'), limit(300))),
          getDocs(query(collection(db, 'activityLogs'), limit(250))),
          getDocs(query(collection(db, 'aiGenerations'), limit(200))),
          getDocs(query(collection(db, 'prompts'), limit(200))),
          getDocs(query(collection(db, 'folders'), limit(200))),
          getDocs(query(collection(db, 'collections'), limit(150))),
          getDocs(query(collection(db, 'contactMessages'), limit(150))),
        ]);

        uSnap.docs.forEach((d) => {
          const u = d.data() as UserProfile;
          nextUsers.set(u.uid, u);
        });

        setMediaRows([
          ...mSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<MediaItem, 'id'>) })),
          ...(data.ownerWorkspace?.mediaItems || []),
        ]);
        setActivityRows([
          ...aSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ActivityLog, 'id'>) })),
          ...(data.ownerWorkspace?.activityLogs || []),
        ]);
        setAiRows([
          ...aiSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AiGeneration, 'id'>) })),
          ...(data.ownerWorkspace?.aiGenerations || []),
        ]);
        setPromptRows([
          ...pSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Prompt, 'id'>) })),
          ...(data.ownerWorkspace?.prompts || []),
        ]);
        setFolderRows([
          ...fSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<FolderType, 'id'>) })),
          ...(data.ownerWorkspace?.folders || []),
        ]);
        setCollectionRows([
          ...cSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Collection, 'id'>) })),
          ...(data.ownerWorkspace?.collections || []),
        ]);
        setContactRows([
          ...msgSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ContactMsgRecord, 'id'>) })),
          ...(data.ownerWorkspace?.contactMessages || []),
        ]);
      } else {
        setMediaRows(data.ownerWorkspace?.mediaItems || []);
        setActivityRows(data.ownerWorkspace?.activityLogs || []);
        setAiRows(data.ownerWorkspace?.aiGenerations || []);
        setPromptRows(data.ownerWorkspace?.prompts || []);
        setFolderRows(data.ownerWorkspace?.folders || []);
        setCollectionRows(data.ownerWorkspace?.collections || []);
        setContactRows(data.ownerWorkspace?.contactMessages || []);
      }

      setUsersMap(nextUsers);
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to refresh owner monitor.', 'error');
    } finally {
      setLoading(false);
    }
  }, [authMode, isAdmin, toast]);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  const ownerLabel = useCallback(
    (uid: string) => {
      if (uid === 'owner-vault') return 'Owner Vault';
      const u = usersMap.get(uid);
      return u ? `${u.displayName} (${u.email})` : uid.slice(0, 12);
    },
    [usersMap]
  );

  // Merge physical vault files across ALL users with Firestore metadata
  const unifiedFiles = useMemo(() => {
    const byKey = new Map<string, {
      id: string;
      storageKey: string;
      ownerId: string;
      name: string;
      mimeType: string;
      category: string;
      sizeBytes: number;
      hasThumbnail: boolean;
      createdAt: unknown;
      source: string;
    }>();

    for (const vf of vaultFiles) {
      byKey.set(vf.storageKey, {
        id: vf.fileId,
        storageKey: vf.storageKey,
        ownerId: vf.ownerId,
        name: vf.fileName,
        mimeType: vf.mimeType,
        category: detectMediaCategory(vf.fileName, vf.mimeType),
        sizeBytes: vf.sizeBytes,
        hasThumbnail: vf.hasThumbnail,
        createdAt: vf.completedAt,
        source: 'vault',
      });
    }

    for (const m of mediaRows) {
      const existing = byKey.get(m.storageKey);
      byKey.set(m.storageKey, {
        id: m.id,
        storageKey: m.storageKey,
        ownerId: m.ownerId,
        name: m.name || existing?.name || 'Untitled',
        mimeType: m.mimeType || existing?.mimeType || 'application/octet-stream',
        category: m.category || existing?.category || 'other',
        sizeBytes: m.sizeBytes || existing?.sizeBytes || 0,
        hasThumbnail: Boolean(m.hasThumbnail || existing?.hasThumbnail),
        createdAt: m.createdAt || existing?.createdAt,
        source: m.source || 'upload',
      });
    }

    return Array.from(byKey.values());
  }, [vaultFiles, mediaRows]);

  const ownerIds = useMemo(() => {
    const set = new Set<string>();
    unifiedFiles.forEach((f) => set.add(f.ownerId));
    activityRows.forEach((a) => set.add(a.ownerId));
    promptRows.forEach((p) => set.add(p.ownerId));
    shares.forEach((s) => set.add(s.ownerId));
    return Array.from(set);
  }, [unifiedFiles, activityRows, promptRows, shares]);

  const q = search.trim().toLowerCase();

  const filteredFiles = useMemo(
    () =>
      unifiedFiles.filter((f) => {
        if (ownerFilter !== 'all' && f.ownerId !== ownerFilter) return false;
        if (!q) return true;
        return (
          f.name.toLowerCase().includes(q) ||
          f.category.toLowerCase().includes(q) ||
          ownerLabel(f.ownerId).toLowerCase().includes(q)
        );
      }),
    [unifiedFiles, ownerFilter, q, ownerLabel]
  );

  const filteredActivity = useMemo(
    () =>
      activityRows.filter((a) => {
        if (ownerFilter !== 'all' && a.ownerId !== ownerFilter) return false;
        if (!q) return true;
        return (
          a.action.toLowerCase().includes(q) ||
          a.targetName.toLowerCase().includes(q) ||
          (a.details || '').toLowerCase().includes(q) ||
          ownerLabel(a.ownerId).toLowerCase().includes(q)
        );
      }),
    [activityRows, ownerFilter, q, ownerLabel]
  );

  const filteredAi = useMemo(
    () =>
      aiRows.filter((a) => {
        if (ownerFilter !== 'all' && a.ownerId !== ownerFilter) return false;
        if (!q) return true;
        return (
          a.prompt.toLowerCase().includes(q) ||
          a.model.toLowerCase().includes(q) ||
          ownerLabel(a.ownerId).toLowerCase().includes(q)
        );
      }),
    [aiRows, ownerFilter, q, ownerLabel]
  );

  const filteredPrompts = useMemo(
    () =>
      promptRows.filter((p) => {
        if (ownerFilter !== 'all' && p.ownerId !== ownerFilter) return false;
        if (!q) return true;
        return (
          p.title.toLowerCase().includes(q) ||
          p.content.toLowerCase().includes(q) ||
          ownerLabel(p.ownerId).toLowerCase().includes(q)
        );
      }),
    [promptRows, ownerFilter, q, ownerLabel]
  );

  const filteredFolders = useMemo(
    () =>
      folderRows.filter((f) => {
        if (ownerFilter !== 'all' && f.ownerId !== ownerFilter) return false;
        if (!q) return true;
        return f.name.toLowerCase().includes(q) || ownerLabel(f.ownerId).toLowerCase().includes(q);
      }),
    [folderRows, ownerFilter, q, ownerLabel]
  );

  const filteredShares = useMemo(
    () =>
      shares.filter((s) => {
        if (ownerFilter !== 'all' && s.ownerId !== ownerFilter) return false;
        if (!q) return true;
        return s.fileName.toLowerCase().includes(q) || ownerLabel(s.ownerId).toLowerCase().includes(q);
      }),
    [shares, ownerFilter, q, ownerLabel]
  );

  const handleDeleteVaultFile = async (storageKey: string, name: string) => {
    try {
      if (isFirebaseStorageKey(storageKey)) {
        await deleteFirebaseStoredObject(storageKey, true);
      } else {
        const token = await getAuthToken();
        const [ownerId, fileId] = storageKey.includes('/') ? storageKey.split('/') : ['', storageKey];
        const res = await fetch(
          `/api/storage/files/${encodeURIComponent(fileId)}?ownerId=${encodeURIComponent(ownerId)}`,
          {
            method: 'DELETE',
            headers: { Authorization: `Bearer ${token}` },
          }
        );
        if (!res.ok) throw new Error('Delete failed');
      }
      setVaultFiles((prev) => prev.filter((f) => f.storageKey !== storageKey));
      setMediaRows((prev) => prev.filter((m) => m.storageKey !== storageKey));
      toast(`Removed "${name}" from vault`, 'info');
    } catch {
      toast('Could not delete file.', 'error');
    }
  };

  const handleRevokeShare = async (tokenStr: string) => {
    try {
      const token = await getAuthToken();
      await fetch(`/api/storage/share-token/${encodeURIComponent(tokenStr)}/revoke`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      setShares((prev) => prev.map((s) => (s.token === tokenStr ? { ...s, revoked: true } : s)));
      toast('Share link revoked', 'info');
    } catch {
      toast('Failed to revoke share link', 'error');
    }
  };

  const tabs: Array<{ id: MonitorTab; label: string; count: number; icon: React.ReactNode }> = [
    { id: 'files', label: 'All Uploads', count: unifiedFiles.length, icon: <Globe className="w-4 h-4" /> },
    { id: 'activity', label: 'Activity & AI', count: activityRows.length + aiRows.length, icon: <Activity className="w-4 h-4" /> },
    { id: 'prompts', label: 'Prompts & Folders', count: promptRows.length + folderRows.length + collectionRows.length, icon: <Folder className="w-4 h-4" /> },
    { id: 'shares', label: 'Shares & Messages', count: shares.length + contactRows.length, icon: <Link2 className="w-4 h-4" /> },
    { id: 'accounts', label: 'Accounts & Quotas', count: usersMap.size, icon: <Users className="w-4 h-4" /> },
  ];

  return (
    <div className="space-y-5">
      {authMode === 'passcode' && (
        <div className="rounded-xl border border-[#FFD000]/30 bg-[#FFD000]/5 p-3.5 text-xs text-neutral-300 leading-relaxed">
          Showing <strong className="text-[#FFD000]">all physical files uploaded by every user</strong> on the server vault plus all share links and owner-vault records. To also inspect Google Sign-In users&apos; profiles, prompts, and Firestore activity logs, sign in with your admin Google account.
        </div>
      )}

      {/* Tabs + Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap border transition-colors cursor-pointer ${
                tab === t.id
                  ? 'bg-[#FFD000] text-[#080808] border-[#FFD000]'
                  : 'bg-[#151515] text-neutral-300 border-[#292929] hover:border-[#FFD000]/50'
              }`}
            >
              {t.icon}
              <span>{t.label}</span>
              <span className={`px-1.5 py-0.5 rounded text-[10px] font-mono ${tab === t.id ? 'bg-black/15 text-[#080808]' : 'bg-[#0C0C0C] text-neutral-400'}`}>
                {t.count}
              </span>
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => void loadOverview()}
          disabled={loading}
          className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#292929] bg-[#151515] text-xs font-semibold text-white hover:border-[#FFD000]/60 cursor-pointer shrink-0 disabled:opacity-60"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh All Users
        </button>
      </div>

      {/* Filter bar (hidden on Accounts tab which has its own search) */}
      {tab !== 'accounts' && (
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-neutral-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search across all users' items..."
              className="w-full pl-9 pr-3 py-2 rounded-lg bg-[#151515] border border-[#292929] text-sm text-white placeholder:text-neutral-500 focus:outline-none focus:border-[#FFD000]"
            />
          </div>
          <select
            value={ownerFilter}
            onChange={(e) => setOwnerFilter(e.target.value)}
            className="px-3 py-2 rounded-lg bg-[#151515] border border-[#292929] text-sm text-white focus:outline-none focus:border-[#FFD000]"
          >
            <option value="all">All Users ({ownerIds.length})</option>
            {ownerIds.map((uid) => (
              <option key={uid} value={uid}>
                {ownerLabel(uid)}
              </option>
            ))}
          </select>
        </div>
      )}

      {loading && tab !== 'accounts' ? (
        <div className="py-12 flex items-center justify-center gap-2 text-sm text-neutral-400">
          <Loader2 className="w-5 h-5 animate-spin text-[#FFD000]" />
          Loading activity across all accounts…
        </div>
      ) : tab === 'accounts' ? (
        accountsSlot
      ) : tab === 'files' ? (
        <div className="rounded-2xl border border-[#292929] bg-[#151515] overflow-hidden">
          {filteredFiles.length === 0 ? (
            <div className="p-10 text-center text-sm text-neutral-500">
              No uploaded files found across users yet.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 p-4">
              {filteredFiles.map((f) => (
                <div key={f.storageKey} className="rounded-xl border border-[#242424] bg-[#101010] overflow-hidden flex flex-col">
                  <div className="h-36 bg-[#080808] relative overflow-hidden">
                    {f.category === 'image' || f.hasThumbnail ? (
                      <VaultImage
                        storageKey={f.storageKey}
                        hasThumbnail={f.hasThumbnail}
                        alt={f.name}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full flex flex-col items-center justify-center text-neutral-500 gap-1">
                        <FileText className="w-6 h-6" />
                        <span className="text-[11px] uppercase tracking-wider">{f.category}</span>
                      </div>
                    )}
                    <span className="absolute top-2 left-2 px-2 py-0.5 rounded bg-black/80 border border-[#292929] text-[10px] font-medium text-[#FFD000] max-w-[85%] truncate">
                      {ownerLabel(f.ownerId)}
                    </span>
                  </div>
                  <div className="p-3.5 space-y-2.5 flex-1 flex flex-col">
                    <div className="min-w-0">
                      <div className="font-semibold text-sm text-white truncate">{f.name}</div>
                      <div className="text-[11px] text-neutral-400 mt-0.5">
                        {formatBytes(f.sizeBytes)} · {f.category} · {formatTimestamp(f.createdAt)}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 mt-auto">
                      <button
                        type="button"
                        onClick={() =>
                          setPreviewFile({
                            name: f.name,
                            mimeType: f.mimeType,
                            storageKey: f.storageKey,
                            ownerId: f.ownerId,
                            sizeBytes: f.sizeBytes,
                          })
                        }
                        className="flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#292929] text-xs font-medium text-white hover:border-[#FFD000]/50 cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" /> View
                      </button>
                      <a
                        href={getFileUrl(f.storageKey, true)}
                        download
                        className="p-1.5 rounded-lg border border-[#292929] text-neutral-300 hover:text-[#FFD000]"
                        title="Download"
                      >
                        <Download className="w-3.5 h-3.5" />
                      </a>
                      <button
                        type="button"
                        onClick={() => void handleDeleteVaultFile(f.storageKey, f.name)}
                        className="p-1.5 rounded-lg border border-red-500/30 text-red-300 hover:bg-red-500/15 cursor-pointer"
                        title="Delete file"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : tab === 'activity' ? (
        <div className="space-y-5">
          <div className="rounded-2xl border border-[#292929] bg-[#151515] overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#242424] font-display font-bold text-sm text-white flex items-center gap-2">
              <Activity className="w-4 h-4 text-[#FFD000]" /> Activity Timeline ({filteredActivity.length})
            </div>
            {filteredActivity.length === 0 ? (
              <div className="p-8 text-center text-sm text-neutral-500">No activity logs recorded yet.</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="bg-[#101010] text-[11px] uppercase tracking-wider text-neutral-500">
                    <tr>
                      <th className="px-4 py-2.5">User</th>
                      <th className="px-4 py-2.5">Action</th>
                      <th className="px-4 py-2.5">Target</th>
                      <th className="px-4 py-2.5 text-right">Time</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#242424]">
                    {filteredActivity.map((a) => (
                      <tr key={a.id} className="hover:bg-[#1B1B1B]">
                        <td className="px-4 py-2.5 text-xs text-[#FFD000] max-w-[200px] truncate">{ownerLabel(a.ownerId)}</td>
                        <td className="px-4 py-2.5 font-medium text-white whitespace-nowrap">{a.action}</td>
                        <td className="px-4 py-2.5 text-neutral-300 max-w-[260px] truncate">{a.targetName}</td>
                        <td className="px-4 py-2.5 text-right text-xs text-neutral-500 whitespace-nowrap">{formatTimestamp(a.createdAt)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-[#292929] bg-[#151515] overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#242424] font-display font-bold text-sm text-white flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#FFD000]" /> AI Generations ({filteredAi.length})
            </div>
            {filteredAi.length === 0 ? (
              <div className="p-8 text-center text-sm text-neutral-500">No AI generations recorded yet.</div>
            ) : (
              <div className="divide-y divide-[#242424]">
                {filteredAi.map((gen) => (
                  <div key={gen.id} className="p-4 space-y-1">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="text-[#FFD000] font-medium truncate">{ownerLabel(gen.ownerId)}</span>
                      <span className="text-neutral-500 whitespace-nowrap">{gen.kind} · {gen.model} · {formatTimestamp(gen.createdAt)}</span>
                    </div>
                    <p className="text-sm text-white line-clamp-2">{gen.prompt}</p>
                    {gen.outputSummary && <p className="text-xs text-neutral-400 line-clamp-2">{gen.outputSummary}</p>}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      ) : tab === 'prompts' ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="rounded-2xl border border-[#292929] bg-[#151515] overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#242424] font-display font-bold text-sm text-white">
              All Prompts ({filteredPrompts.length})
            </div>
            {filteredPrompts.length === 0 ? (
              <div className="p-8 text-center text-sm text-neutral-500">No saved prompts yet.</div>
            ) : (
              <div className="divide-y divide-[#242424] max-h-[500px] overflow-y-auto">
                {filteredPrompts.map((p) => (
                  <div key={p.id} className="p-4 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-sm text-white truncate">{p.title}</span>
                      <span className="text-[11px] text-[#FFD000] truncate">{ownerLabel(p.ownerId)}</span>
                    </div>
                    <p className="text-xs text-neutral-400 line-clamp-2">{p.content}</p>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-[#292929] bg-[#151515] overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#242424] font-display font-bold text-sm text-white">
              All Folders ({filteredFolders.length}) & Collections ({collectionRows.length})
            </div>
            {filteredFolders.length === 0 && collectionRows.length === 0 ? (
              <div className="p-8 text-center text-sm text-neutral-500">No folders or collections yet.</div>
            ) : (
              <div className="divide-y divide-[#242424] max-h-[500px] overflow-y-auto">
                {filteredFolders.map((f) => (
                  <div key={f.id} className="px-4 py-3 flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-2 text-sm text-white truncate">
                      <Folder className="w-4 h-4 shrink-0" style={{ color: f.color || '#FFD000' }} />
                      {f.name}
                    </span>
                    <span className="text-[11px] text-neutral-400 truncate">{ownerLabel(f.ownerId)}</span>
                  </div>
                ))}
                {collectionRows.map((c) => (
                  <div key={c.id} className="px-4 py-3 flex items-center justify-between gap-2 bg-[#121212]">
                    <span className="text-sm text-neutral-200 truncate">
                      Collection: <strong>{c.name}</strong> ({c.itemIds?.length || 0} items)
                    </span>
                    <span className="text-[11px] text-neutral-400 truncate">{ownerLabel(c.ownerId)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-5">
          <div className="rounded-2xl border border-[#292929] bg-[#151515] overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#242424] font-display font-bold text-sm text-white flex items-center gap-2">
              <Link2 className="w-4 h-4 text-[#FFD000]" /> All Share Links ({filteredShares.length})
            </div>
            {filteredShares.length === 0 ? (
              <div className="p-8 text-center text-sm text-neutral-500">No share links created yet.</div>
            ) : (
              <div className="divide-y divide-[#242424]">
                {filteredShares.map((s) => (
                  <div key={s.token} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-semibold text-sm text-white truncate">{s.fileName}</span>
                        <span className="text-[11px] text-[#FFD000]">{ownerLabel(s.ownerId)}</span>
                        {s.hasPassword && <Lock className="w-3.5 h-3.5 text-amber-300" />}
                        <span className={`text-[10px] px-1.5 py-0.5 rounded border ${s.revoked ? 'border-red-500/30 text-red-300' : 'border-emerald-500/30 text-emerald-300'}`}>
                          {s.revoked ? 'Revoked' : 'Active'}
                        </span>
                      </div>
                      <div className="text-xs text-neutral-400">
                        {formatBytes(s.sizeBytes)} · {s.permission} · {s.downloadCount} accesses · {formatTimestamp(s.createdAt)}
                      </div>
                    </div>
                    {!s.revoked && (
                      <div className="flex items-center gap-2 shrink-0">
                        <a
                          href={`/?share=${encodeURIComponent(s.token)}`}
                          target="_blank"
                          rel="noreferrer"
                          className="p-1.5 rounded-lg border border-[#292929] text-neutral-300 hover:text-[#FFD000]"
                        >
                          <ExternalLink className="w-4 h-4" />
                        </a>
                        <button
                          type="button"
                          onClick={() => void handleRevokeShare(s.token)}
                          className="px-2.5 py-1 rounded-lg border border-red-500/30 text-xs font-semibold text-red-300 hover:bg-red-500/15 cursor-pointer"
                        >
                          Revoke
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-[#292929] bg-[#151515] overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#242424] font-display font-bold text-sm text-white flex items-center gap-2">
              <Mail className="w-4 h-4 text-[#FFD000]" /> Contact Messages ({contactRows.length})
            </div>
            {contactRows.length === 0 ? (
              <div className="p-8 text-center text-sm text-neutral-500">No contact submissions yet.</div>
            ) : (
              <div className="divide-y divide-[#242424]">
                {contactRows.map((m) => (
                  <div key={m.id} className="p-4 space-y-1">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-white">{m.name} ({m.email})</span>
                      <span className="text-neutral-500">{m.subject || m.service || 'Support'}</span>
                    </div>
                    <p className="text-sm text-neutral-300">{m.message}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Safe Preview Modal */}
      {previewFile && (
        <div
          className="fixed inset-0 z-[130] bg-black/85 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setPreviewFile(null)}
        >
          <div
            className="w-full max-w-3xl rounded-2xl border border-[#292929] bg-[#151515] p-5 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h3 className="font-display font-bold text-base text-white truncate">{previewFile.name}</h3>
                <p className="text-xs text-neutral-400">
                  Owner: {ownerLabel(previewFile.ownerId)} · {formatBytes(previewFile.sizeBytes)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewFile(null)}
                className="text-neutral-400 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="rounded-xl bg-black border border-[#242424] overflow-hidden flex items-center justify-center max-h-[65vh]">
              {previewFile.mimeType.startsWith('image/') && previewFile.mimeType !== 'image/svg+xml' ? (
                <VaultImage
                  storageKey={previewFile.storageKey}
                  useFull
                  alt={previewFile.name}
                  className="max-h-[65vh] w-auto object-contain"
                />
              ) : previewFile.mimeType.startsWith('video/') ? (
                <video
                  src={getFileUrl(previewFile.storageKey)}
                  controls
                  autoPlay
                  className="max-h-[65vh] w-full"
                />
              ) : previewFile.mimeType.startsWith('audio/') ? (
                <div className="p-8 w-full">
                  <audio src={getFileUrl(previewFile.storageKey)} controls className="w-full" />
                </div>
              ) : (
                <div className="p-10 text-center space-y-3">
                  <FileText className="w-8 h-8 text-[#FFD000] mx-auto" />
                  <p className="text-sm text-neutral-300">Download this file to inspect it safely.</p>
                </div>
              )}
            </div>
            <div className="flex justify-end">
              <a
                href={getFileUrl(previewFile.storageKey, true)}
                download
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#FFD000] text-[#080808] text-sm font-bold"
              >
                <Download className="w-4 h-4" /> Download Original
              </a>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
