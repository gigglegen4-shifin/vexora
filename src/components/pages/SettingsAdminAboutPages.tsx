import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Download,
  HardDrive,
  Instagram,
  Lock,
  Mail,
  MessageCircle,
  Save,
  Search,
  Send,
  Shield,
  Sparkles,
  Users,
} from 'lucide-react';
import { useVexora } from '../../context/VexoraContext';
import { AI_LANGUAGES, AI_STYLES, VEXORA_BRAND, formatBytes } from '../../types/vexora';
import { VexoraLogo } from '../ui/VexoraBrand';
import { AdminActivityMonitor } from './AdminActivityMonitor';

export function SettingsPage() {
  const {
    profile,
    aiStatus,
    capabilities,
    mediaItems,
    folders,
    collections,
    prompts,
    updateProfileSettings,
    signOut,
    toast,
  } = useVexora();

  const [displayName, setDisplayName] = useState(profile?.displayName || '');
  const [bio, setBio] = useState(profile?.bio || '');
  const [themePreference, setThemePreference] = useState<'dark' | 'light'>(profile?.themePreference || 'dark');
  const [notifyUploads, setNotifyUploads] = useState(profile?.notifyUploads !== false);
  const [notifyStorage, setNotifyStorage] = useState(profile?.notifyStorage !== false);
  const [notifyAi, setNotifyAi] = useState(profile?.notifyAi !== false);
  const [defaultSharePermission, setDefaultSharePermission] = useState<'view' | 'download'>(
    profile?.defaultSharePermission || 'view'
  );
  const [trashRetentionDays, setTrashRetentionDays] = useState(profile?.trashRetentionDays || 30);
  const [aiLanguage, setAiLanguage] = useState(profile?.aiLanguage || 'auto');
  const [aiStyle, setAiStyle] = useState<'friendly' | 'casual' | 'formal' | 'professional' | 'creative'>(
    profile?.aiStyle || 'friendly'
  );
  const [aiLength, setAiLength] = useState<'concise' | 'balanced' | 'detailed'>(
    profile?.aiLength || 'balanced'
  );
  const [aiCustomInstructions, setAiCustomInstructions] = useState(profile?.aiCustomInstructions || '');
  const [aiMemoryEnabled, setAiMemoryEnabled] = useState(profile?.aiMemoryEnabled !== false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!profile) return;
    setDisplayName(profile.displayName || '');
    setBio(profile.bio || '');
    setThemePreference(profile.themePreference || 'dark');
    setNotifyUploads(profile.notifyUploads !== false);
    setNotifyStorage(profile.notifyStorage !== false);
    setNotifyAi(profile.notifyAi !== false);
    setDefaultSharePermission(profile.defaultSharePermission || 'view');
    setTrashRetentionDays(profile.trashRetentionDays || 30);
    setAiLanguage(profile.aiLanguage || 'auto');
    setAiStyle(profile.aiStyle || 'friendly');
    setAiLength(profile.aiLength || 'balanced');
    setAiCustomInstructions(profile.aiCustomInstructions || '');
    setAiMemoryEnabled(profile.aiMemoryEnabled !== false);
  }, [profile]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await updateProfileSettings({
        displayName: displayName.trim().slice(0, 80) || 'Creator',
        bio: bio.trim().slice(0, 300),
        themePreference,
        notifyUploads,
        notifyStorage,
        notifyAi,
        defaultSharePermission,
        trashRetentionDays: Math.min(365, Math.max(1, Number(trashRetentionDays) || 30)),
        aiLanguage,
        aiStyle,
        aiLength,
        aiCustomInstructions: aiCustomInstructions.trim().slice(0, 1200),
        aiMemoryEnabled,
      });
    } finally {
      setSaving(false);
    }
  };

  const handleExport = () => {
    const blob = new Blob(
      [
        JSON.stringify(
          {
            platform: VEXORA_BRAND.fullName,
            exportedAt: new Date().toISOString(),
            profile,
            mediaItems,
            folders,
            collections,
            prompts,
          },
          null,
          2
        ),
      ],
      { type: 'application/json' }
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `vexora-account-export-${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    toast('Account data exported', 'success');
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="font-display font-extrabold text-2xl sm:text-3xl text-white tracking-tight">
          Settings
        </h1>
        <p className="text-sm text-neutral-400 mt-1">
          Configure your creator profile, workspace preferences, notifications, and sharing defaults.
        </p>
      </div>

      <form onSubmit={handleSave} className="space-y-6">
        <div className="rounded-2xl border border-[#292929] bg-[#151515] p-6 space-y-4">
          <h2 className="font-display font-bold text-base text-white">Profile</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs uppercase tracking-wider text-neutral-400">Display Name</label>
              <input
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg bg-[#0D0D0D] border border-[#292929] text-sm text-white focus:outline-none focus:border-[#FFD000]"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs uppercase tracking-wider text-neutral-400">Email</label>
              <input
                type="email"
                value={profile?.email || ''}
                disabled
                className="w-full px-3.5 py-2.5 rounded-lg bg-[#0B0B0B] border border-[#242424] text-sm text-neutral-500 cursor-not-allowed"
              />
            </div>
          </div>
          <div className="space-y-1.5">
            <label className="text-xs uppercase tracking-wider text-neutral-400">Bio</label>
            <textarea
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              rows={2}
              placeholder="Creative director, AI artist, filmmaker..."
              className="w-full px-3.5 py-2.5 rounded-lg bg-[#0D0D0D] border border-[#292929] text-sm text-white placeholder:text-neutral-600 focus:outline-none focus:border-[#FFD000]"
            />
          </div>
        </div>

        <div className="rounded-2xl border border-[#292929] bg-[#151515] p-6 space-y-4">
          <h2 className="font-display font-bold text-base text-white">Workspace & Sharing</h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs uppercase tracking-wider text-neutral-400">Theme</label>
              <select
                value={themePreference}
                onChange={(e) => setThemePreference(e.target.value as 'dark' | 'light')}
                className="w-full px-3 py-2.5 rounded-lg bg-[#0D0D0D] border border-[#292929] text-sm text-white focus:outline-none focus:border-[#FFD000]"
              >
                <option value="dark">Dark (Default)</option>
                <option value="light">Light</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <label className="text-xs uppercase tracking-wider text-neutral-400">Default Share Access</label>
              <select
                value={defaultSharePermission}
                onChange={(e) => setDefaultSharePermission(e.target.value as 'view' | 'download')}
                className="w-full px-3 py-2.5 rounded-lg bg-[#0D0D0D] border border-[#292929] text-sm text-white focus:outline-none focus:border-[#FFD000]"
              >
                <option value="view">View Only</option>
                <option value="download">Allow Download</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <label className="text-xs uppercase tracking-wider text-neutral-400">Trash Retention (Days)</label>
              <input
                type="number"
                min={1}
                max={365}
                value={trashRetentionDays}
                onChange={(e) => setTrashRetentionDays(Number(e.target.value))}
                className="w-full px-3.5 py-2.5 rounded-lg bg-[#0D0D0D] border border-[#292929] text-sm text-white focus:outline-none focus:border-[#FFD000]"
              />
            </div>
          </div>

          <div className="pt-2 space-y-2.5">
            <label className="flex items-center gap-2.5 text-sm text-neutral-200 cursor-pointer">
              <input
                type="checkbox"
                checked={notifyUploads}
                onChange={(e) => setNotifyUploads(e.target.checked)}
                className="accent-[#FFD000] w-4 h-4"
              />
              Upload completion & duplicate alerts
            </label>
            <label className="flex items-center gap-2.5 text-sm text-neutral-200 cursor-pointer">
              <input
                type="checkbox"
                checked={notifyStorage}
                onChange={(e) => setNotifyStorage(e.target.checked)}
                className="accent-[#FFD000] w-4 h-4"
              />
              Storage quota warning alerts
            </label>
            <label className="flex items-center gap-2.5 text-sm text-neutral-200 cursor-pointer">
              <input
                type="checkbox"
                checked={notifyAi}
                onChange={(e) => setNotifyAi(e.target.checked)}
                className="accent-[#FFD000] w-4 h-4"
              />
              AI Studio generation notifications
            </label>
          </div>

          <div className="pt-2">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#FFD000] text-[#080808] text-sm font-bold hover:bg-[#FFDC40] disabled:opacity-60 cursor-pointer"
            >
              <Save className="w-4 h-4" />
              {saving ? 'Saving...' : 'Save Settings'}
            </button>
          </div>
        </div>
        <div className="rounded-2xl border border-[#292929] bg-[#151515] p-6 space-y-4">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[#FFD000]" />
            <h2 className="font-display font-bold text-base text-white">VEXORA AI Language & Personality</h2>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs uppercase tracking-wider text-neutral-400">Default Language</label>
              <select
                value={aiLanguage}
                onChange={(e) => setAiLanguage(e.target.value)}
                className="w-full px-3 py-2.5 rounded-lg bg-[#0D0D0D] border border-[#292929] text-sm text-white focus:outline-none focus:border-[#FFD000]"
              >
                {AI_LANGUAGES.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <label className="text-xs uppercase tracking-wider text-neutral-400">Personality Style</label>
              <select
                value={aiStyle}
                onChange={(e) =>
                  setAiStyle(e.target.value as 'friendly' | 'casual' | 'formal' | 'professional' | 'creative')
                }
                className="w-full px-3 py-2.5 rounded-lg bg-[#0D0D0D] border border-[#292929] text-sm text-white focus:outline-none focus:border-[#FFD000]"
              >
                {AI_STYLES.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <label className="text-xs uppercase tracking-wider text-neutral-400">Response Length</label>
              <select
                value={aiLength}
                onChange={(e) => setAiLength(e.target.value as 'concise' | 'balanced' | 'detailed')}
                className="w-full px-3 py-2.5 rounded-lg bg-[#0D0D0D] border border-[#292929] text-sm text-white focus:outline-none focus:border-[#FFD000]"
              >
                <option value="concise">Concise</option>
                <option value="balanced">Balanced</option>
                <option value="detailed">Detailed</option>
              </select>
            </div>
          </div>
          <div className="space-y-1.5">
            <label className="text-xs uppercase tracking-wider text-neutral-400">Custom Instructions</label>
            <textarea
              value={aiCustomInstructions}
              onChange={(e) => setAiCustomInstructions(e.target.value)}
              rows={2}
              placeholder="e.g. Prefer Malayalam or Manglish when chatting casually, give step-by-step creative prompts..."
              className="w-full px-3.5 py-2.5 rounded-lg bg-[#0D0D0D] border border-[#292929] text-sm text-white placeholder:text-neutral-600 focus:outline-none focus:border-[#FFD000]"
            />
          </div>
          <label className="flex items-center gap-2.5 text-sm text-neutral-200 cursor-pointer">
            <input
              type="checkbox"
              checked={aiMemoryEnabled}
              onChange={(e) => setAiMemoryEnabled(e.target.checked)}
              className="accent-[#FFD000] w-4 h-4"
            />
            Allow VEXORA AI to use your saved memory items across conversations
          </label>
          <div className="pt-1">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#FFD000] text-[#080808] text-sm font-bold hover:bg-[#FFDC40] disabled:opacity-60 cursor-pointer"
            >
              <Save className="w-4 h-4" />
              {saving ? 'Saving...' : 'Save Settings'}
            </button>
          </div>
        </div>
      </form>

      {/* AI & Storage Info */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="rounded-2xl border border-[#292929] bg-[#151515] p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-white font-display font-bold text-sm">
              <Sparkles className="w-4 h-4 text-[#FFD000]" />
              AI Provider Status
            </div>
            {aiStatus?.freeTierOnly !== false && (
              <span className="px-2 py-0.5 rounded text-[10px] font-semibold uppercase tracking-wider bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                Free Tier Only
              </span>
            )}
          </div>
          {aiStatus?.providers && aiStatus.providers.length > 0 ? (
            <div className="space-y-2">
              {aiStatus.providers.map((p) => (
                <div
                  key={p.id}
                  className="p-2.5 rounded-lg bg-[#0D0D0D] border border-[#242424] space-y-2"
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <div>
                      <div className="font-semibold text-white">{p.name}</div>
                      <div className="text-[11px] text-neutral-500">{p.note}</div>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-semibold uppercase tracking-wider shrink-0 ${
                        p.connected
                          ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                          : 'bg-neutral-800 text-neutral-400 border border-neutral-700'
                      }`}
                    >
                      {p.connected ? 'Connected' : 'Disabled'}
                    </span>
                  </div>
                  {p.models && p.models.length > 0 && (
                    <div className="pt-1.5 border-t border-[#1D1D1D] space-y-1">
                      {p.models.map((m) => (
                        <div key={m.id} className="flex items-center justify-between gap-2 text-[11px]">
                          <span className="text-neutral-300 truncate">{m.label}</span>
                          <span
                            className={`text-[10px] font-mono shrink-0 ${
                              m.cooldownSeconds && m.cooldownSeconds > 0
                                ? 'text-amber-400'
                                : 'text-emerald-400'
                            }`}
                          >
                            {m.cooldownSeconds && m.cooldownSeconds > 0
                              ? `Cooldown ${m.cooldownSeconds > 60 ? `${Math.ceil(m.cooldownSeconds / 60)}m` : `${m.cooldownSeconds}s`}`
                              : 'Ready'}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-neutral-300 leading-relaxed">
              Status: {aiStatus?.configured ? 'Server-side AI configured and ready.' : 'Awaiting GEMINI_API_KEY configuration in Settings > Secrets.'}
            </p>
          )}
          <p className="text-[11px] text-neutral-500">
            Paid billing models are blocked automatically in Free Tier mode. API keys stay strictly on the server via Settings &gt; Secrets.
          </p>
        </div>

        <div className="rounded-2xl border border-[#292929] bg-[#151515] p-5 space-y-2">
          <div className="flex items-center gap-2 text-white font-display font-bold text-sm">
            <HardDrive className="w-4 h-4 text-[#FFD000]" />
            Account Storage Quota
          </div>
          <div className="font-mono text-lg text-[#FFD000]">
            {formatBytes(profile?.storageUsedBytes || 0)} / {(profile?.storageQuotaBytes ?? 0) > 0 ? formatBytes(profile!.storageQuotaBytes) : 'No App Cap'}
          </div>
          <p className="text-[11px] text-neutral-500">
            {capabilities ? `Server vault disk free: ${formatBytes(capabilities.diskFreeBytes)}.` : 'Live capacity synced from vault.'}
          </p>
        </div>
      </div>

      {/* Data & Session */}
      <div className="rounded-2xl border border-[#292929] bg-[#151515] p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display font-bold text-base text-white">Workspace Data & Access Lock</h2>
          <p className="text-xs text-neutral-400 mt-0.5">
            Download a portable JSON copy of your library metadata or lock VEXORA safely.
          </p>
        </div>
        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={handleExport}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-[#292929] text-sm text-white hover:border-[#FFD000]/50 cursor-pointer"
          >
            <Download className="w-4 h-4" />
            Export JSON
          </button>
          <button
            type="button"
            onClick={() => void signOut()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-[#FFD000]/40 bg-[#FFD000]/10 text-sm font-semibold text-[#FFD000] hover:bg-[#FFD000]/20 cursor-pointer"
          >
            <Lock className="w-4 h-4" />
            Lock VEXORA
          </button>
        </div>
      </div>
    </div>
  );
}

export function AdminPage() {
  const { isAdmin, allUsersAdmin, capabilities, adminUpdateUser, toast } = useVexora();
  const [search, setSearch] = useState('');
  const [quotaDrafts, setQuotaDrafts] = useState<Record<string, string>>({});

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allUsersAdmin.filter((u) => {
      if (!q) return true;
      return u.email.toLowerCase().includes(q) || u.displayName.toLowerCase().includes(q);
    });
  }, [allUsersAdmin, search]);

  if (!isAdmin) {
    return (
      <div className="rounded-2xl border border-red-500/30 bg-[#151515] p-10 text-center max-w-lg mx-auto">
        <Shield className="w-8 h-8 text-red-400 mx-auto mb-3" />
        <h2 className="font-display font-bold text-xl text-white">Administrator Access Required</h2>
        <p className="text-sm text-neutral-400 mt-2">
          This command panel is restricted to verified VEXORA administrators.
        </p>
      </div>
    );
  }

  const totalAllocated = allUsersAdmin.reduce((s, u) => s + (u.storageQuotaBytes || 0), 0);
  const totalUsed = allUsersAdmin.reduce((s, u) => s + (u.storageUsedBytes || 0), 0);

  const handleSaveQuota = async (uid: string, gbText: string) => {
    const gb = Number(gbText);
    if (!Number.isFinite(gb) || gb < 0 || gb > 100000) {
      toast('Enter 0 (no app cap) or a valid quota in GB.', 'warning');
      return;
    }
    await adminUpdateUser(uid, { storageQuotaBytes: Math.round(gb * 1024 * 1024 * 1024) });
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display font-extrabold text-2xl sm:text-3xl text-white tracking-tight">
          Admin Command Panel
        </h1>
        <p className="text-sm text-neutral-400 mt-1">
          Manage platform accounts, storage quotas, roles, and monitor underlying vault disk capacity.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl border border-[#292929] bg-[#151515] p-5">
          <div className="text-xs uppercase tracking-wider text-neutral-400 flex items-center justify-between">
            <span>Total Users</span>
            <Users className="w-4 h-4 text-[#FFD000]" />
          </div>
          <div className="font-display font-extrabold text-2xl text-white mt-2">{allUsersAdmin.length}</div>
        </div>
        <div className="rounded-2xl border border-[#292929] bg-[#151515] p-5">
          <div className="text-xs uppercase tracking-wider text-neutral-400">Allocated Quotas</div>
          <div className="font-display font-extrabold text-2xl text-white mt-2">{formatBytes(totalAllocated)}</div>
        </div>
        <div className="rounded-2xl border border-[#292929] bg-[#151515] p-5">
          <div className="text-xs uppercase tracking-wider text-neutral-400">Total Used</div>
          <div className="font-display font-extrabold text-2xl text-[#FFD000] mt-2">{formatBytes(totalUsed)}</div>
        </div>
        <div className="rounded-2xl border border-[#292929] bg-[#151515] p-5">
          <div className="text-xs uppercase tracking-wider text-neutral-400">Vault Disk Free</div>
          <div className="font-display font-extrabold text-2xl text-emerald-300 mt-2">
            {capabilities ? formatBytes(capabilities.diskFreeBytes) : '—'}
          </div>
        </div>
      </div>

      <AdminActivityMonitor
        accountsSlot={
          <div className="rounded-2xl border border-[#292929] bg-[#151515] overflow-hidden">
            <div className="p-4 border-b border-[#242424] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <h2 className="font-display font-bold text-base text-white">Accounts & Quota Controls</h2>
              <div className="relative w-full sm:w-64">
                <Search className="w-4 h-4 text-neutral-500 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search user..."
                  className="w-full pl-9 pr-3 py-1.5 rounded-lg bg-[#0D0D0D] border border-[#292929] text-sm text-white placeholder:text-neutral-500 focus:outline-none focus:border-[#FFD000]"
                />
              </div>
            </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-[#101010] text-[11px] uppercase tracking-wider text-neutral-500">
              <tr>
                <th className="px-4 py-3">User</th>
                <th className="px-4 py-3">Used</th>
                <th className="px-4 py-3">Quota (GB)</th>
                <th className="px-4 py-3">Role</th>
                <th className="px-4 py-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#242424]">
              {filteredUsers.map((u) => {
                const draft = quotaDrafts[u.uid] ?? String(Math.round((u.storageQuotaBytes || 0) / (1024 * 1024 * 1024)));
                return (
                  <tr key={u.uid} className="hover:bg-[#1B1B1B]">
                    <td className="px-4 py-3">
                      <div className="font-medium text-white">{u.displayName}</div>
                      <div className="text-xs text-neutral-400">{u.email}</div>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-neutral-300">
                      {formatBytes(u.storageUsedBytes || 0)}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1.5">
                        <input
                          type="number"
                          min={0}
                          value={draft}
                          onChange={(e) => setQuotaDrafts((prev) => ({ ...prev, [u.uid]: e.target.value }))}
                          title="0 = no arbitrary app quota (bounded by real disk)"
                          className="w-20 px-2 py-1 rounded bg-[#0D0D0D] border border-[#292929] text-xs text-white font-mono"
                        />
                        <button
                          type="button"
                          onClick={() => void handleSaveQuota(u.uid, draft)}
                          className="px-2.5 py-1 rounded bg-[#FFD000] text-[#080808] text-xs font-bold cursor-pointer"
                        >
                          Save
                        </button>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <select
                        value={u.role}
                        onChange={(e) => void adminUpdateUser(u.uid, { role: e.target.value as 'user' | 'admin' })}
                        className="px-2 py-1 rounded bg-[#0D0D0D] border border-[#292929] text-xs text-white"
                      >
                        <option value="user">User</option>
                        <option value="admin">Admin</option>
                      </select>
                    </td>
                    <td className="px-4 py-3">
                      <select
                        value={u.status}
                        onChange={(e) => void adminUpdateUser(u.uid, { status: e.target.value as 'active' | 'suspended' })}
                        className="px-2 py-1 rounded bg-[#0D0D0D] border border-[#292929] text-xs text-white"
                      >
                        <option value="active">Active</option>
                        <option value="suspended">Suspended</option>
                      </select>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
        }
      />
    </div>
  );
}

export function AboutContactPage({ mode }: { mode: 'about' | 'contact' }) {
  const { profile, submitContactMessage, toast } = useVexora();
  const [name, setName] = useState(profile?.displayName || '');
  const [email, setEmail] = useState(profile?.email || '');
  const [service, setService] = useState('AI Creative & Storage Support');
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !email.trim() || !message.trim()) {
      toast('Please complete all required fields.', 'warning');
      return;
    }
    setSending(true);
    try {
      await submitContactMessage({
        name: name.trim(),
        email: email.trim(),
        service,
        message: message.trim(),
      });
      setSent(true);
      setMessage('');
      toast('Message sent to VEXORA', 'success');
    } catch {
      toast('Could not submit message right now. Please reach out on WhatsApp or Email.', 'error');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="rounded-2xl border border-[#292929] bg-[#151515] p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
        <div className="space-y-2.5">
          <VexoraLogo />
          <h1 className="font-display font-extrabold text-2xl sm:text-3xl text-white tracking-tight pt-2">
            {mode === 'about' ? 'About VEXORA ULTIMATE' : 'Contact VEXORA'}
          </h1>
          <p className="text-xs font-semibold tracking-[0.22em] text-[#FFD000]">
            {VEXORA_BRAND.tagline}
          </p>
          <p className="text-sm text-neutral-300 leading-relaxed max-w-2xl">
            VEXORA is an advanced AI creative workspace and digital cloud storage ecosystem where creators generate, upload, organize, protect, and share original-quality media assets at scale.
          </p>
        </div>
      </div>

      {/* Official channels */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <a
          href={VEXORA_BRAND.whatsappUrl}
          target="_blank"
          rel="noreferrer"
          className="rounded-2xl border border-[#292929] bg-[#151515] p-5 hover:border-[#FFD000]/60 transition-colors"
        >
          <MessageCircle className="w-5 h-5 text-[#FFD000] mb-3" />
          <div className="font-display font-bold text-white">WhatsApp</div>
          <div className="text-sm text-neutral-300 mt-1">{VEXORA_BRAND.whatsapp}</div>
        </a>
        <a
          href={VEXORA_BRAND.instagramUrl}
          target="_blank"
          rel="noreferrer"
          className="rounded-2xl border border-[#292929] bg-[#151515] p-5 hover:border-[#FFD000]/60 transition-colors"
        >
          <Instagram className="w-5 h-5 text-[#FFD000] mb-3" />
          <div className="font-display font-bold text-white">Instagram</div>
          <div className="text-sm text-neutral-300 mt-1">{VEXORA_BRAND.instagram}</div>
        </a>
        <a
          href={VEXORA_BRAND.emailUrl}
          className="rounded-2xl border border-[#292929] bg-[#151515] p-5 hover:border-[#FFD000]/60 transition-colors"
        >
          <Mail className="w-5 h-5 text-[#FFD000] mb-3" />
          <div className="font-display font-bold text-white">Email</div>
          <div className="text-sm text-neutral-300 mt-1 break-all">{VEXORA_BRAND.email}</div>
        </a>
      </div>

      {mode === 'about' ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {[
            {
              title: 'Original-Quality Cloud Vault',
              body: 'Every uploaded image, video, audio track, document, and archive is preserved untouched with separate preview thumbnails and SHA-256 checksums.',
            },
            {
              title: 'Resumable Chunked Transfers',
              body: 'Engineered with multi-part sessions, pause/resume controls, retry recovery, and HTTP Range video streaming for large creative productions.',
            },
            {
              title: 'Integrated AI Studio',
              body: 'Prompt-assisted writing, analysis, and multimodal media generation backed directly by live server-side AI workflows.',
            },
            {
              title: 'Security-First Sharing',
              body: 'Cryptographic share tokens with optional password hashing, expiration dates, download controls, and instant revocation.',
            },
          ].map((card) => (
            <div key={card.title} className="rounded-2xl border border-[#292929] bg-[#151515] p-5 space-y-1.5">
              <h3 className="font-display font-bold text-base text-white">{card.title}</h3>
              <p className="text-sm text-neutral-400 leading-relaxed">{card.body}</p>
            </div>
          ))}
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="rounded-2xl border border-[#292929] bg-[#151515] p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display font-bold text-lg text-white">Send a Message</h2>
            {sent && (
              <span className="inline-flex items-center gap-1.5 text-xs text-emerald-300 font-medium">
                <CheckCircle2 className="w-4 h-4" /> Received
              </span>
            )}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs uppercase tracking-wider text-neutral-400">Name</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg bg-[#0D0D0D] border border-[#292929] text-sm text-white focus:outline-none focus:border-[#FFD000]"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs uppercase tracking-wider text-neutral-400">Email</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg bg-[#0D0D0D] border border-[#292929] text-sm text-white focus:outline-none focus:border-[#FFD000]"
              />
            </div>
          </div>
          <div className="space-y-1.5">
            <label className="text-xs uppercase tracking-wider text-neutral-400">Topic / Service</label>
            <select
              value={service}
              onChange={(e) => setService(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-lg bg-[#0D0D0D] border border-[#292929] text-sm text-white focus:outline-none focus:border-[#FFD000]"
            >
              <option>AI Creative & Storage Support</option>
              <option>AI Promotional Videos</option>
              <option>Storage Quota Expansion</option>
              <option>Instagram Reels & Branding</option>
              <option>Business Partnership</option>
            </select>
          </div>
          <div className="space-y-1.5">
            <label className="text-xs uppercase tracking-wider text-neutral-400">Message</label>
            <textarea
              required
              rows={4}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Tell us what you are building..."
              className="w-full px-3.5 py-2.5 rounded-lg bg-[#0D0D0D] border border-[#292929] text-sm text-white placeholder:text-neutral-600 focus:outline-none focus:border-[#FFD000]"
            />
          </div>
          <button
            type="submit"
            disabled={sending}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#FFD000] text-[#080808] text-sm font-bold hover:bg-[#FFDC40] disabled:opacity-60 cursor-pointer"
          >
            <Send className="w-4 h-4" />
            {sending ? 'Sending...' : 'Send Message'}
          </button>
        </form>
      )}
    </div>
  );
}
