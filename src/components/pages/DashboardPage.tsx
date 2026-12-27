import { useMemo, useRef } from 'react';
import {
  ArrowRight,
  Bell,
  FileText,
  Folder,
  FolderPlus,
  HardDrive,
  Heart,
  Image as ImageIcon,
  Layers,
  Sparkles,
  Upload,
  UploadCloud,
  Video,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useVexora } from '../../context/VexoraContext';
import { formatBytes, formatTimestamp, getGreeting } from '../../types/vexora';
import { EmptyState, VaultImage } from '../ui/VexoraBrand';

const CATEGORY_COLORS = {
  Images: '#FFD000',
  Videos: '#FFFFFF',
  Documents: '#A3A3A3',
  Other: '#525252',
};

export function DashboardPage() {
  const {
    profile,
    capabilities,
    mediaItems,
    folders,
    collections,
    prompts,
    aiGenerations,
    notifications,
    enqueueUploads,
    setRoute,
  } = useVexora();

  const imgInputRef = useRef<HTMLInputElement>(null);
  const vidInputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const activeItems = useMemo(() => mediaItems.filter((m) => !m.isTrashed), [mediaItems]);
  const activeFolders = useMemo(() => folders.filter((f) => !f.isTrashed), [folders]);
  const activeCollections = useMemo(() => collections.filter((c) => !c.isTrashed), [collections]);

  const stats = useMemo(() => {
    const images = activeItems.filter((m) => m.category === 'image');
    const videos = activeItems.filter((m) => m.category === 'video');
    const docs = activeItems.filter((m) => m.category === 'document');
    const others = activeItems.filter((m) => !['image', 'video', 'document'].includes(m.category));
    const usedBytes = mediaItems.reduce((sum, m) => sum + (m.sizeBytes || 0), 0);
    const configuredQuota = profile?.storageQuotaBytes ?? 0;
    const isDiskGoverned = configuredQuota <= 0;
    const quotaBytes = isDiskGoverned ? capabilities?.diskTotalBytes || 0 : configuredQuota;
    const availableBytes = isDiskGoverned
      ? capabilities?.diskFreeBytes || 0
      : Math.max(0, configuredQuota - usedBytes);
    const favoritesCount =
      activeItems.filter((m) => m.isFavorite).length +
      activeFolders.filter((f) => f.isFavorite).length +
      prompts.filter((p) => p.isFavorite).length;

    return {
      totalImages: images.length,
      totalVideos: videos.length,
      totalFiles: activeItems.length,
      usedBytes,
      availableBytes,
      quotaBytes,
      usedPercent: quotaBytes > 0 ? Math.min(100, Math.round((usedBytes / quotaBytes) * 100)) : 0,
      totalFolders: activeFolders.length,
      favoritesCount,
      totalCollections: activeCollections.length,
      totalAi: aiGenerations.length,
      breakdown: [
        { name: 'Images', value: images.reduce((s, m) => s + m.sizeBytes, 0) },
        { name: 'Videos', value: videos.reduce((s, m) => s + m.sizeBytes, 0) },
        { name: 'Documents', value: docs.reduce((s, m) => s + m.sizeBytes, 0) },
        { name: 'Other', value: others.reduce((s, m) => s + m.sizeBytes, 0) },
      ],
    };
  }, [activeItems, activeFolders, activeCollections, mediaItems, prompts, aiGenerations, profile, capabilities]);

  // Real upload activity over the last 7 days derived strictly from Firestore createdAt
  const activitySeries = useMemo(() => {
    const days: Array<{ label: string; key: string; count: number }> = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const key = d.toISOString().slice(0, 10);
      days.push({
        label: d.toLocaleDateString(undefined, { weekday: 'short' }),
        key,
        count: 0,
      });
    }
    const map = new Map(days.map((d) => [d.key, d]));
    for (const item of mediaItems) {
      const raw = item.createdAt as { toDate?: () => Date } | string | undefined;
      let dt: Date | null = null;
      if (raw && typeof raw === 'object' && typeof raw.toDate === 'function') dt = raw.toDate();
      else if (typeof raw === 'string') dt = new Date(raw);
      if (!dt || Number.isNaN(dt.getTime())) continue;
      const bucket = map.get(dt.toISOString().slice(0, 10));
      if (bucket) bucket.count += 1;
    }
    return days;
  }, [mediaItems]);

  const recentUploads = useMemo(() => activeItems.slice(0, 6), [activeItems]);
  const favoriteItems = useMemo(() => activeItems.filter((m) => m.isFavorite).slice(0, 4), [activeItems]);

  const quickActions = [
    { label: 'Upload Images', icon: ImageIcon, onClick: () => imgInputRef.current?.click() },
    { label: 'Upload Videos', icon: Video, onClick: () => vidInputRef.current?.click() },
    { label: 'Upload Files', icon: UploadCloud, onClick: () => fileInputRef.current?.click() },
    { label: 'Open AI Studio', icon: Sparkles, onClick: () => setRoute('ai-studio') },
    { label: 'Create Folder', icon: FolderPlus, onClick: () => setRoute('folders') },
    { label: 'Create Collection', icon: Layers, onClick: () => setRoute('collections') },
    { label: 'Browse Library', icon: FileText, onClick: () => setRoute('files') },
    { label: 'Manage Storage', icon: HardDrive, onClick: () => setRoute('storage') },
  ];

  const kpiCards = [
    { label: 'Total Images', value: String(stats.totalImages), icon: ImageIcon, onClick: () => setRoute('images') },
    { label: 'Total Videos', value: String(stats.totalVideos), icon: Video, onClick: () => setRoute('videos') },
    { label: 'Total Files', value: String(stats.totalFiles), icon: FileText, onClick: () => setRoute('files') },
    { label: 'Storage Used', value: formatBytes(stats.usedBytes), icon: HardDrive, onClick: () => setRoute('storage') },
    { label: 'Available Storage', value: formatBytes(stats.availableBytes), icon: Upload, onClick: () => setRoute('storage') },
    { label: 'Total Folders', value: String(stats.totalFolders), icon: Folder, onClick: () => setRoute('folders') },
    { label: 'Favorites', value: String(stats.favoritesCount), icon: Heart, onClick: () => setRoute('favorites') },
    { label: 'Collections', value: String(stats.totalCollections), icon: Layers, onClick: () => setRoute('collections') },
    { label: 'AI Generations', value: String(stats.totalAi), icon: Sparkles, onClick: () => setRoute('ai-studio') },
  ];

  const hasStorageData = stats.breakdown.some((b) => b.value > 0);

  return (
    <div className="space-y-8">
      {/* Hidden quick upload inputs */}
      <input
        ref={imgInputRef}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files?.length) enqueueUploads(e.target.files);
          e.target.value = '';
        }}
      />
      <input
        ref={vidInputRef}
        type="file"
        accept="video/*"
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files?.length) enqueueUploads(e.target.files);
          e.target.value = '';
        }}
      />
      <input
        ref={fileInputRef}
        type="file"
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files?.length) enqueueUploads(e.target.files);
          e.target.value = '';
        }}
      />

      {/* Welcome Hero */}
      <section className="rounded-2xl border border-[#292929] bg-[linear-gradient(125deg,#151515_0%,#0E0E0E_65%,#1A1600_100%)] p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div>
          <p className="text-xs font-mono tracking-[0.2em] text-[#FFD000] mb-2">
            COMMAND CENTER
          </p>
          <h1 className="font-display font-extrabold text-2xl sm:text-4xl text-white tracking-tight">
            {getGreeting()}, {profile?.displayName?.split(' ')[0] || 'Creator'}
          </h1>
          <p className="mt-2 text-sm sm:text-base text-neutral-400">
            Your creative universe is ready. Drop files anywhere or press Ctrl+V to upload images instantly.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#FFD000] text-[#080808] text-sm font-bold hover:bg-[#FFDC40] transition-colors cursor-pointer vx-gold-shadow"
          >
            <UploadCloud className="w-4 h-4" />
            <span>Upload Media</span>
          </button>
          <button
            type="button"
            onClick={() => setRoute('ai-studio')}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg border border-[#292929] bg-[#151515] text-white text-sm font-semibold hover:border-[#FFD000]/60 hover:text-[#FFD000] transition-colors cursor-pointer"
          >
            <Sparkles className="w-4 h-4 text-[#FFD000]" />
            <span>Open AI Studio</span>
          </button>
        </div>
      </section>

      {/* 9 Live Database Statistics */}
      <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5">
        {kpiCards.map((card) => {
          const Icon = card.icon;
          return (
            <button
              key={card.label}
              type="button"
              onClick={card.onClick}
              className="text-left p-4 rounded-xl border border-[#292929] bg-[#151515] vx-card-hover cursor-pointer"
            >
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs text-neutral-400 truncate">{card.label}</span>
                <Icon className="w-4 h-4 text-[#FFD000] shrink-0" />
              </div>
              <p className="font-display font-bold text-2xl text-white tabular-nums tracking-tight">
                {card.value}
              </p>
            </button>
          );
        })}
      </section>

      {/* Quick Actions */}
      <section>
        <h2 className="font-display font-bold text-lg text-white mb-4">Quick Actions</h2>
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3">
          {quickActions.map((act) => {
            const Icon = act.icon;
            return (
              <button
                key={act.label}
                type="button"
                onClick={act.onClick}
                className="flex flex-col items-center justify-center gap-2.5 p-4 rounded-xl border border-[#292929] bg-[#151515] vx-card-hover text-center cursor-pointer"
              >
                <span className="w-9 h-9 rounded-lg bg-[#FFD000]/10 border border-[#FFD000]/25 flex items-center justify-center text-[#FFD000]">
                  <Icon className="w-4 h-4" />
                </span>
                <span className="text-xs font-medium text-neutral-200 leading-tight">{act.label}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Storage Overview & Upload Activity Charts */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-5 rounded-2xl border border-[#292929] bg-[#151515] p-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="font-display font-bold text-base text-white">Storage Usage Overview</h2>
              <p className="text-xs text-neutral-400 font-mono tabular-nums mt-0.5">
                {formatBytes(stats.usedBytes)} of {formatBytes(stats.quotaBytes)} ({stats.usedPercent}%)
              </p>
            </div>
            <button
              type="button"
              onClick={() => setRoute('storage')}
              className="text-xs text-[#FFD000] hover:underline inline-flex items-center gap-1 cursor-pointer"
            >
              Details <ArrowRight className="w-3 h-3" />
            </button>
          </div>

          <div className="h-52">
            {hasStorageData ? (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={stats.breakdown.filter((b) => b.value > 0)}
                    dataKey="value"
                    nameKey="name"
                    innerRadius={52}
                    outerRadius={80}
                    paddingAngle={2}
                    stroke="#151515"
                    strokeWidth={2}
                  >
                    {stats.breakdown
                      .filter((b) => b.value > 0)
                      .map((entry) => (
                        <Cell
                          key={entry.name}
                          fill={CATEGORY_COLORS[entry.name as keyof typeof CATEGORY_COLORS]}
                        />
                      ))}
                  </Pie>
                  <Tooltip
                    formatter={(val) => formatBytes(Number(val))}
                    contentStyle={{
                      backgroundColor: '#111',
                      border: '1px solid #292929',
                      borderRadius: '10px',
                      color: '#fff',
                      fontSize: '12px',
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex flex-col items-center justify-center text-neutral-500 text-xs">
                <HardDrive className="w-7 h-7 mb-2 text-neutral-600" />
                <span>Upload files to visualize storage distribution.</span>
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2 pt-3 border-t border-[#242424] text-xs">
            {stats.breakdown.map((b) => (
              <div key={b.name} className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-neutral-400">
                  <span
                    className="w-2.5 h-2.5 rounded-sm"
                    style={{ backgroundColor: CATEGORY_COLORS[b.name as keyof typeof CATEGORY_COLORS] }}
                  />
                  {b.name}
                </span>
                <span className="font-mono tabular-nums text-neutral-200">{formatBytes(b.value)}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-7 rounded-2xl border border-[#292929] bg-[#151515] p-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="font-display font-bold text-base text-white">Upload Activity (7 Days)</h2>
              <p className="text-xs text-neutral-400 mt-0.5">Calculated live from database records</p>
            </div>
            <button
              type="button"
              onClick={() => setRoute('uploads')}
              className="text-xs text-[#FFD000] hover:underline inline-flex items-center gap-1 cursor-pointer"
            >
              Upload Manager <ArrowRight className="w-3 h-3" />
            </button>
          </div>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={activitySeries}>
                <XAxis dataKey="label" stroke="#666" fontSize={12} tickLine={false} axisLine={false} />
                <YAxis stroke="#666" fontSize={12} allowDecimals={false} tickLine={false} axisLine={false} />
                <Tooltip
                  cursor={{ fill: 'rgba(255,208,0,0.08)' }}
                  contentStyle={{
                    backgroundColor: '#111',
                    border: '1px solid #292929',
                    borderRadius: '10px',
                    color: '#fff',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="count" name="Files Uploaded" fill="#FFD000" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </section>

      {/* Recent Uploads & Notifications */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-8 rounded-2xl border border-[#292929] bg-[#151515] p-6">
          <div className="flex items-center justify-between mb-5">
            <h2 className="font-display font-bold text-base text-white">Recent Uploads</h2>
            <button
              type="button"
              onClick={() => setRoute('files')}
              className="text-xs text-[#FFD000] hover:underline cursor-pointer"
            >
              View All
            </button>
          </div>

          {recentUploads.length === 0 ? (
            <EmptyState
              icon={<UploadCloud className="w-6 h-6" />}
              title="No files uploaded yet"
              description="Upload images, videos, documents, or archives to build your VEXORA cloud library."
              actionLabel="Upload First File"
              onAction={() => fileInputRef.current?.click()}
            />
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3.5">
              {recentUploads.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() =>
                    setRoute(item.category === 'image' ? 'images' : item.category === 'video' ? 'videos' : 'files')
                  }
                  className="text-left rounded-xl border border-[#292929] bg-[#101010] overflow-hidden vx-card-hover cursor-pointer"
                >
                  <div className="aspect-[4/3] bg-[#0B0B0B] overflow-hidden">
                    {item.category === 'image' || item.category === 'video' ? (
                      <VaultImage
                        storageKey={item.storageKey}
                        hasThumbnail={item.hasThumbnail}
                        alt={item.name}
                        className="w-full h-full object-cover"
                        fallbackIcon={item.category === 'video' ? <Video className="w-6 h-6" /> : <ImageIcon className="w-6 h-6" />}
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-[#FFD000]">
                        <FileText className="w-7 h-7" />
                      </div>
                    )}
                  </div>
                  <div className="p-3">
                    <p className="text-xs font-medium text-white truncate">{item.name}</p>
                    <p className="text-[11px] text-neutral-500 font-mono tabular-nums mt-0.5">
                      {formatBytes(item.sizeBytes)}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-4 rounded-2xl border border-[#292929] bg-[#151515] p-6 flex flex-col gap-6">
          <div>
            <div className="flex items-center justify-between mb-3">
              <h2 className="font-display font-bold text-base text-white">Notifications</h2>
              <button
                type="button"
                onClick={() => setRoute('notifications')}
                className="text-xs text-[#FFD000] hover:underline cursor-pointer"
              >
                All
              </button>
            </div>
            {notifications.length === 0 ? (
              <p className="text-xs text-neutral-500 py-4">No notifications yet.</p>
            ) : (
              <div className="space-y-2.5">
                {notifications.slice(0, 4).map((n) => (
                  <div key={n.id} className="p-3 rounded-xl bg-[#101010] border border-[#242424] text-xs">
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className="font-semibold text-white inline-flex items-center gap-1.5 truncate">
                        <Bell className="w-3 h-3 text-[#FFD000] shrink-0" />
                        {n.title}
                      </span>
                      <span className="text-[10px] text-neutral-500 shrink-0">
                        {formatTimestamp(n.createdAt)}
                      </span>
                    </div>
                    <p className="text-neutral-400 line-clamp-2">{n.message}</p>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="border-t border-[#242424] pt-5">
            <div className="flex items-center justify-between mb-3">
              <h2 className="font-display font-bold text-base text-white">Favorites</h2>
              <button
                type="button"
                onClick={() => setRoute('favorites')}
                className="text-xs text-[#FFD000] hover:underline cursor-pointer"
              >
                View
              </button>
            </div>
            {favoriteItems.length === 0 ? (
              <p className="text-xs text-neutral-500">Star items to keep them close at hand.</p>
            ) : (
              <div className="space-y-2">
                {favoriteItems.map((item) => (
                  <div key={item.id} className="flex items-center justify-between text-xs py-1.5">
                    <span className="text-neutral-200 truncate">{item.name}</span>
                    <Heart className="w-3.5 h-3.5 text-[#FFD000] fill-[#FFD000] shrink-0" />
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
