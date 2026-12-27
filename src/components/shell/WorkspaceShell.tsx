import React, { useMemo, useRef, useState } from 'react';
import {
  Activity,
  Archive,
  Bell,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Clock,
  Folder,
  FolderOpen,
  HardDrive,
  Heart,
  Image as ImageIcon,
  Info,
  LayoutDashboard,
  Layers,
  Lock,
  Menu,
  MessageSquare,
  Pause,
  Play,
  RefreshCw,
  Search,
  Settings,
  Share2,
  Shield,
  Sparkles,
  Trash2,
  Upload,
  UploadCloud,
  Video,
  Wrench,
  X,
} from 'lucide-react';
import { useVexora } from '../../context/VexoraContext';
import { NavRoute, formatBytes } from '../../types/vexora';
import { VexoraLogo } from '../ui/VexoraBrand';

interface NavGroup {
  title: string;
  items: Array<{ id: NavRoute; label: string; icon: React.ComponentType<{ className?: string }>; adminOnly?: boolean }>;
}

const NAV_GROUPS: NavGroup[] = [
  {
    title: 'OVERVIEW',
    items: [{ id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard }],
  },
  {
    title: 'LIBRARY',
    items: [
      { id: 'images', label: 'Images', icon: ImageIcon },
      { id: 'videos', label: 'Videos', icon: Video },
      { id: 'files', label: 'All Files', icon: FolderOpen },
      { id: 'prompts', label: 'Prompt Library', icon: BookOpen },
      { id: 'ai-studio', label: 'AI Studio', icon: Sparkles },
      { id: 'tools', label: 'Tools', icon: Wrench },
    ],
  },
  {
    title: 'ORGANIZE',
    items: [
      { id: 'favorites', label: 'Favorites', icon: Heart },
      { id: 'collections', label: 'Collections', icon: Layers },
      { id: 'folders', label: 'Folders', icon: Folder },
      { id: 'recent', label: 'Recent', icon: Clock },
      { id: 'shared', label: 'Shared Links', icon: Share2 },
      { id: 'trash', label: 'Trash', icon: Trash2 },
    ],
  },
  {
    title: 'STORAGE',
    items: [
      { id: 'storage', label: 'Storage Manager', icon: HardDrive },
      { id: 'uploads', label: 'Upload Manager', icon: UploadCloud },
      { id: 'backups', label: 'Backup Center', icon: Archive },
    ],
  },
  {
    title: 'SYSTEM',
    items: [
      { id: 'notifications', label: 'Notifications', icon: Bell },
      { id: 'activity', label: 'Activity History', icon: Activity },
      { id: 'settings', label: 'Settings', icon: Settings },
    ],
  },
  {
    title: 'PLATFORM',
    items: [
      { id: 'about', label: 'About VEXORA', icon: Info },
      { id: 'contact', label: 'Contact Us', icon: MessageSquare },
    ],
  },
  {
    title: 'ADMINISTRATION',
    items: [{ id: 'admin', label: 'Admin Panel', icon: Shield, adminOnly: true }],
  },
];

export function WorkspaceShell({ children }: { children: React.ReactNode }) {
  const {
    profile,
    capabilities,
    isAdmin,
    route,
    setRoute,
    globalSearch,
    setGlobalSearch,
    mediaItems,
    folders,
    collections,
    prompts,
    notifications,
    uploads,
    enqueueUploads,
    pauseUpload,
    resumeUpload,
    retryUpload,
    cancelUpload,
    signOut,
    toasts,
    dismissToast,
  } = useVexora();

  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const [dockMinimized, setDockMinimized] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const unreadCount = useMemo(() => notifications.filter((n) => !n.isRead).length, [notifications]);
  const activeUploads = useMemo(
    () => uploads.filter((u) => u.status === 'uploading' || u.status === 'waiting' || u.status === 'paused' || u.status === 'failed'),
    [uploads]
  );

  const searchResults = useMemo(() => {
    const q = globalSearch.trim().toLowerCase();
    if (!q) return null;
    const files = mediaItems
      .filter(
        (m) =>
          !m.isTrashed &&
          (m.name.toLowerCase().includes(q) ||
            (m.description || '').toLowerCase().includes(q) ||
            (m.tags || []).some((t) => t.toLowerCase().includes(q)))
      )
      .slice(0, 6);
    const matchedFolders = folders
      .filter((f) => !f.isTrashed && f.name.toLowerCase().includes(q))
      .slice(0, 4);
    const matchedCollections = collections
      .filter((c) => !c.isTrashed && c.name.toLowerCase().includes(q))
      .slice(0, 3);
    const matchedPrompts = prompts
      .filter((p) => p.title.toLowerCase().includes(q) || p.content.toLowerCase().includes(q))
      .slice(0, 3);
    return { files, matchedFolders, matchedCollections, matchedPrompts };
  }, [globalSearch, mediaItems, folders, collections, prompts]);

  const effectiveQuota = (profile?.storageQuotaBytes ?? 0) > 0
    ? profile!.storageQuotaBytes
    : capabilities?.diskTotalBytes || 0;

  const storagePercent = useMemo(() => {
    const used = profile?.storageUsedBytes || 0;
    return effectiveQuota > 0 ? Math.min(100, Math.round((used / effectiveQuota) * 100)) : 0;
  }, [profile?.storageUsedBytes, effectiveQuota]);

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    if (e.dataTransfer.types.includes('Files')) setDragActive(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    if (e.currentTarget === e.target) setDragActive(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragActive(false);
    if (e.dataTransfer.files?.length) {
      enqueueUploads(e.dataTransfer.files);
    }
  };

  const navigate = (target: NavRoute) => {
    setRoute(target);
    setMobileOpen(false);
    setSearchOpen(false);
  };

  return (
    <div
      className="min-h-screen bg-[#080808] text-white flex relative"
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      {/* Hidden global file input */}
      <input
        ref={fileInputRef}
        type="file"
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files?.length) {
            enqueueUploads(e.target.files);
            e.target.value = '';
          }
        }}
      />

      {/* Global Drag & Drop Overlay */}
      {dragActive && (
        <div
          className="fixed inset-0 z-[110] bg-[#080808]/90 backdrop-blur-md flex items-center justify-center p-6 pointer-events-none"
          aria-hidden="true"
        >
          <div className="max-w-lg w-full rounded-3xl border-2 border-dashed border-[#FFD000] bg-[#151515] p-12 text-center shadow-[0_0_60px_rgba(255,208,0,0.2)]">
            <UploadCloud className="w-12 h-12 text-[#FFD000] mx-auto mb-4" />
            <h2 className="font-display font-bold text-2xl text-white">Drop files to upload</h2>
            <p className="mt-2 text-sm text-neutral-400">
              Original quality preserved with resumable chunked cloud upload.
            </p>
          </div>
        </div>
      )}

      {/* Mobile sidebar backdrop */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/75 lg:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}

      {/* Collapsible Sidebar */}
      <aside
        className={`fixed lg:sticky top-0 left-0 z-50 h-screen bg-[#0D0D0D] border-r border-[#242424] flex flex-col transition-all duration-200 ${
          collapsed ? 'lg:w-[74px]' : 'lg:w-[252px]'
        } ${mobileOpen ? 'translate-x-0 w-[264px]' : '-translate-x-full lg:translate-x-0'}`}
      >
        <div className="h-16 px-4 flex items-center justify-between border-b border-[#1E1E1E] shrink-0">
          <button type="button" onClick={() => navigate('dashboard')} className="cursor-pointer min-w-0">
            <VexoraLogo compact={collapsed} />
          </button>
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="hidden lg:inline-flex items-center justify-center w-7 h-7 rounded-md text-neutral-400 hover:text-white hover:bg-[#1C1C1C] cursor-pointer"
          >
            {collapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            aria-label="Close sidebar"
            className="lg:hidden text-neutral-400 hover:text-white p-1"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation groups */}
        <nav className="flex-1 overflow-y-auto px-2.5 py-4 space-y-5">
          {NAV_GROUPS.map((group) => {
            const visibleItems = group.items.filter((item) => !item.adminOnly || isAdmin);
            if (!visibleItems.length) return null;
            return (
              <div key={group.title}>
                {!collapsed && (
                  <p className="px-3 mb-1.5 text-[10px] font-semibold tracking-[0.14em] text-neutral-500">
                    {group.title}
                  </p>
                )}
                <div className="space-y-0.5">
                  {visibleItems.map((item) => {
                    const Icon = item.icon;
                    const active = route === item.id;
                    const badge =
                      item.id === 'notifications' && unreadCount > 0
                        ? unreadCount
                        : item.id === 'uploads' && activeUploads.length > 0
                        ? activeUploads.length
                        : 0;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => navigate(item.id)}
                        title={collapsed ? item.label : undefined}
                        className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#FFD000] text-[#080808] font-bold'
                            : 'text-neutral-300 hover:text-white hover:bg-[#1A1A1A]'
                        } ${collapsed ? 'justify-center px-0' : ''}`}
                      >
                        <Icon className="w-4 h-4 shrink-0" />
                        {!collapsed && <span className="truncate flex-1 text-left">{item.label}</span>}
                        {!collapsed && badge > 0 && (
                          <span
                            className={`text-[10px] font-mono tabular-nums px-1.5 py-0.5 rounded-full ${
                              active ? 'bg-[#080808] text-[#FFD000]' : 'bg-[#FFD000]/15 text-[#FFD000]'
                            }`}
                          >
                            {badge}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </nav>

        {/* Compact Storage Meter & Lock VEXORA Footer */}
        <div className="p-3.5 border-t border-[#1E1E1E] shrink-0 space-y-2.5">
          {!collapsed && (
            <button
              type="button"
              onClick={() => navigate('storage')}
              className="w-full text-left p-3 rounded-xl bg-[#151515] border border-[#292929] hover:border-[#FFD000]/50 transition-colors cursor-pointer"
            >
              <div className="flex items-center justify-between text-xs mb-2">
                <span className="font-medium text-neutral-300">Cloud Storage</span>
                <span className="font-mono tabular-nums text-[#FFD000]">{storagePercent}%</span>
              </div>
              <div className="h-1.5 rounded-full bg-[#292929] overflow-hidden">
                <div
                  className="h-full rounded-full bg-[#FFD000] transition-all duration-300"
                  style={{ width: `${storagePercent}%` }}
                />
              </div>
              <p className="mt-2 text-[11px] text-neutral-400 font-mono tabular-nums">
                {formatBytes(profile?.storageUsedBytes || 0)} / {effectiveQuota > 0 ? formatBytes(effectiveQuota) : '—'}
              </p>
            </button>
          )}
          <button
            type="button"
            onClick={signOut}
            title="Lock VEXORA"
            className={`w-full inline-flex items-center justify-center gap-2 rounded-xl border border-[#292929] bg-[#141414] text-neutral-300 hover:text-[#FFD000] hover:border-[#FFD000]/40 hover:bg-[#FFD000]/10 transition-colors cursor-pointer ${
              collapsed ? 'h-10' : 'px-3 py-2.5 text-xs font-semibold'
            }`}
          >
            <Lock className="w-3.5 h-3.5 shrink-0" />
            {!collapsed && <span>Lock VEXORA</span>}
          </button>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Header */}
        <header className="sticky top-0 z-30 h-16 px-4 sm:px-6 bg-[#080808]/90 backdrop-blur-xl border-b border-[#222222] flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 flex-1 min-w-0 max-w-xl">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open menu"
              className="lg:hidden inline-flex items-center justify-center w-9 h-9 rounded-lg border border-[#292929] bg-[#151515] text-white shrink-0"
            >
              <Menu className="w-4 h-4" />
            </button>

            {/* Global Instant Search */}
            <div className="relative flex-1 min-w-0">
              <Search className="w-4 h-4 text-neutral-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={globalSearch}
                onFocus={() => setSearchOpen(true)}
                onBlur={() => window.setTimeout(() => setSearchOpen(false), 180)}
                onChange={(e) => {
                  setGlobalSearch(e.target.value);
                  setSearchOpen(true);
                }}
                placeholder="Search images, videos, files, folders, prompts, tags…"
                className="w-full h-10 pl-9 pr-3 rounded-xl bg-[#151515] border border-[#292929] text-sm text-white placeholder:text-neutral-500 focus:outline-none focus:border-[#FFD000] transition-colors"
              />

              {searchOpen && searchResults && (
                <div className="absolute left-0 right-0 top-12 rounded-xl border border-[#292929] bg-[#141414] shadow-2xl p-3 max-h-[420px] overflow-y-auto z-50">
                  {searchResults.files.length === 0 &&
                  searchResults.matchedFolders.length === 0 &&
                  searchResults.matchedCollections.length === 0 &&
                  searchResults.matchedPrompts.length === 0 ? (
                    <p className="text-xs text-neutral-400 py-4 text-center">
                      No matching assets found for “{globalSearch}”.
                    </p>
                  ) : (
                    <div className="space-y-3 text-xs">
                      {searchResults.files.length > 0 && (
                        <div>
                          <p className="text-[10px] font-semibold text-neutral-500 uppercase px-2 mb-1">Files</p>
                          {searchResults.files.map((f) => (
                            <button
                              key={f.id}
                              type="button"
                              onClick={() => navigate(f.category === 'image' ? 'images' : f.category === 'video' ? 'videos' : 'files')}
                              className="w-full flex items-center justify-between gap-2 px-2 py-2 rounded-lg hover:bg-[#1F1F1F] text-left text-neutral-200 cursor-pointer"
                            >
                              <span className="truncate">{f.name}</span>
                              <span className="font-mono text-neutral-500 shrink-0">{formatBytes(f.sizeBytes)}</span>
                            </button>
                          ))}
                        </div>
                      )}
                      {searchResults.matchedFolders.length > 0 && (
                        <div>
                          <p className="text-[10px] font-semibold text-neutral-500 uppercase px-2 mb-1">Folders</p>
                          {searchResults.matchedFolders.map((fl) => (
                            <button
                              key={fl.id}
                              type="button"
                              onClick={() => navigate('folders')}
                              className="w-full px-2 py-1.5 rounded-lg hover:bg-[#1F1F1F] text-left text-neutral-200 cursor-pointer"
                            >
                              {fl.name}
                            </button>
                          ))}
                        </div>
                      )}
                      {searchResults.matchedPrompts.length > 0 && (
                        <div>
                          <p className="text-[10px] font-semibold text-neutral-500 uppercase px-2 mb-1">Prompts</p>
                          {searchResults.matchedPrompts.map((p) => (
                            <button
                              key={p.id}
                              type="button"
                              onClick={() => navigate('prompts')}
                              className="w-full px-2 py-1.5 rounded-lg hover:bg-[#1F1F1F] text-left text-neutral-200 cursor-pointer truncate"
                            >
                              {p.title}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => navigate('ai-studio')}
              className="hidden sm:inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg border border-[#292929] bg-[#151515] text-xs font-semibold text-white hover:border-[#FFD000]/60 hover:text-[#FFD000] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5 text-[#FFD000]" />
              <span>AI Studio</span>
            </button>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg bg-[#FFD000] text-[#080808] text-xs font-bold hover:bg-[#FFDC40] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Upload</span>
            </button>

            <button
              type="button"
              onClick={() => navigate('notifications')}
              aria-label="Notifications"
              className="relative inline-flex items-center justify-center w-9 h-9 rounded-lg border border-[#292929] bg-[#151515] text-neutral-300 hover:text-white hover:border-[#FFD000]/50 cursor-pointer shrink-0"
            >
              <Bell className="w-4 h-4" />
              {unreadCount > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-[#FFD000] text-[#080808] text-[10px] font-bold font-mono flex items-center justify-center">
                  {unreadCount > 9 ? '9+' : unreadCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => navigate('settings')}
              title={profile?.displayName || 'Profile'}
              className="inline-flex items-center gap-2 pl-1 pr-2 h-9 rounded-lg border border-[#292929] bg-[#151515] hover:border-[#FFD000]/50 cursor-pointer shrink-0"
            >
              {profile?.photoUrl ? (
                <img
                  src={profile.photoUrl}
                  alt={profile.displayName}
                  className="w-6 h-6 rounded-md object-cover"
                  referrerPolicy="no-referrer"
                />
              ) : (
                <div className="w-6 h-6 rounded-md bg-[#FFD000]/20 text-[#FFD000] text-xs font-bold flex items-center justify-center">
                  {(profile?.displayName || 'U').slice(0, 1).toUpperCase()}
                </div>
              )}
              <span className="hidden xl:inline text-xs font-medium text-neutral-200 max-w-[100px] truncate">
                {profile?.displayName || 'Creator'}
              </span>
            </button>

            <button
              type="button"
              onClick={signOut}
              aria-label="Lock VEXORA"
              title="Lock VEXORA"
              className="inline-flex items-center gap-1.5 px-2.5 h-9 rounded-lg border border-[#292929] bg-[#151515] text-neutral-300 hover:text-[#FFD000] hover:border-[#FFD000]/50 transition-colors cursor-pointer shrink-0 text-xs font-semibold"
            >
              <Lock className="w-3.5 h-3.5" />
              <span className="hidden md:inline">Lock</span>
            </button>
          </div>
        </header>

        {/* Active Page Viewport */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1600px] w-full mx-auto animate-vx-fade-in">
          {children}
        </main>
      </div>

      {/* Floating Active Upload Dock */}
      {activeUploads.length > 0 && route !== 'uploads' && (
        <div className="fixed bottom-4 right-4 z-40 w-[330px] max-w-[calc(100vw-2rem)] rounded-2xl border border-[#292929] bg-[#141414]/95 backdrop-blur-xl shadow-2xl overflow-hidden">
          <div className="px-4 py-3 border-b border-[#242424] flex items-center justify-between">
            <button
              type="button"
              onClick={() => navigate('uploads')}
              className="text-xs font-bold text-white hover:text-[#FFD000] flex items-center gap-2 cursor-pointer"
            >
              <UploadCloud className="w-4 h-4 text-[#FFD000]" />
              <span>Uploads ({activeUploads.length} active)</span>
            </button>
            <button
              type="button"
              onClick={() => setDockMinimized((m) => !m)}
              className="text-xs text-neutral-400 hover:text-white cursor-pointer"
            >
              {dockMinimized ? 'Expand' : 'Hide'}
            </button>
          </div>
          {!dockMinimized && (
            <div className="max-h-56 overflow-y-auto divide-y divide-[#222]">
              {activeUploads.slice(0, 4).map((task) => (
                <div key={task.id} className="p-3 space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="truncate font-medium text-neutral-200">{task.fileName}</span>
                    <span className="font-mono tabular-nums text-[#FFD000] shrink-0">
                      {task.status === 'failed' ? 'Failed' : `${task.progress}%`}
                    </span>
                  </div>
                  <div className="h-1 rounded-full bg-[#292929] overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${
                        task.status === 'failed' ? 'bg-red-500' : 'bg-[#FFD000]'
                      }`}
                      style={{ width: `${task.progress}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-neutral-400">
                    <span className="font-mono tabular-nums">
                      {task.status === 'uploading' && `${formatBytes(task.speedBps)}/s`}
                      {task.status === 'paused' && 'Paused'}
                      {task.status === 'waiting' && 'Waiting…'}
                      {task.status === 'failed' && (task.error || 'Error')}
                    </span>
                    <div className="flex items-center gap-1.5">
                      {task.status === 'uploading' && (
                        <button type="button" onClick={() => pauseUpload(task.id)} aria-label="Pause" className="hover:text-white cursor-pointer">
                          <Pause className="w-3.5 h-3.5" />
                        </button>
                      )}
                      {task.status === 'paused' && (
                        <button type="button" onClick={() => resumeUpload(task.id)} aria-label="Resume" className="hover:text-[#FFD000] cursor-pointer">
                          <Play className="w-3.5 h-3.5" />
                        </button>
                      )}
                      {task.status === 'failed' && (
                        <button type="button" onClick={() => retryUpload(task.id)} aria-label="Retry" className="hover:text-[#FFD000] cursor-pointer">
                          <RefreshCw className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <button type="button" onClick={() => cancelUpload(task.id)} aria-label="Cancel" className="hover:text-red-400 cursor-pointer">
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Toast Stack */}
      <div className="fixed top-20 right-4 z-[100] flex flex-col gap-2 pointer-events-none">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`pointer-events-auto flex items-center gap-3 px-4 py-3 rounded-xl border text-xs font-medium shadow-xl backdrop-blur-xl ${
              t.type === 'success'
                ? 'bg-[#151515]/95 border-[#FFD000]/50 text-white'
                : t.type === 'error'
                ? 'bg-red-950/95 border-red-500/50 text-red-100'
                : t.type === 'warning'
                ? 'bg-amber-950/95 border-amber-500/50 text-amber-100'
                : 'bg-[#151515]/95 border-[#292929] text-neutral-100'
            }`}
          >
            <span>{t.title}</span>
            <button type="button" onClick={() => dismissToast(t.id)} aria-label="Dismiss" className="text-neutral-400 hover:text-white cursor-pointer">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
