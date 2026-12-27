import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  CheckCircle2,
  CloudUpload,
  Database,
  Download,
  FileArchive,
  FileText,
  Film,
  HardDrive,
  Image as ImageIcon,
  Loader2,
  Music,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Trash2,
  Upload,
  X,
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
import { checkFirebaseStorageAvailable } from '../../lib/cloudStorage';
import { getAuthToken } from '../../lib/firebase';
import {
  MediaCategory,
  UploadTaskStatus,
  formatBytes,
  formatDuration,
  formatTimestamp,
} from '../../types/vexora';
import { EmptyState } from '../ui/VexoraBrand';

const CATEGORY_COLORS: Record<MediaCategory, string> = {
  image: '#FFD000',
  video: '#FFFFFF',
  document: '#A3A3A3',
  audio: '#F59E0B',
  archive: '#737373',
  other: '#525252',
};

const STATUS_BADGE: Record<UploadTaskStatus, { label: string; cls: string }> = {
  waiting: { label: 'Waiting', cls: 'bg-[#1E1E1E] text-neutral-300 border-[#333333]' },
  uploading: { label: 'Uploading', cls: 'bg-[#FFD000]/15 text-[#FFD000] border-[#FFD000]/40' },
  paused: { label: 'Paused', cls: 'bg-amber-500/15 text-amber-300 border-amber-500/40' },
  completed: { label: 'Completed', cls: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40' },
  failed: { label: 'Failed', cls: 'bg-red-500/15 text-red-300 border-red-500/40' },
};

export function UploadManagerPage() {
  const {
    uploads,
    enqueueUploads,
    pauseUpload,
    resumeUpload,
    retryUpload,
    cancelUpload,
    clearCompletedUploads,
    capabilities,
    setRoute,
  } = useVexora();

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);

  const stats = useMemo(() => {
    const waiting = uploads.filter((u) => u.status === 'waiting').length;
    const uploading = uploads.filter((u) => u.status === 'uploading').length;
    const paused = uploads.filter((u) => u.status === 'paused').length;
    const completed = uploads.filter((u) => u.status === 'completed').length;
    const failed = uploads.filter((u) => u.status === 'failed').length;
    const totalSpeed = uploads
      .filter((u) => u.status === 'uploading')
      .reduce((acc, u) => acc + u.speedBps, 0);
    return { waiting, uploading, paused, completed, failed, totalSpeed };
  }, [uploads]);

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragging(false);
    if (e.dataTransfer.files?.length) {
      enqueueUploads(e.dataTransfer.files);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display font-extrabold text-2xl sm:text-3xl text-white tracking-tight">
            Upload Manager
          </h1>
          <p className="text-sm text-neutral-400 mt-1">
            Resumable chunked cloud uploads preserving original file quality with SHA-256 verification.
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          {stats.completed > 0 && (
            <button
              type="button"
              onClick={clearCompletedUploads}
              className="px-3.5 py-2 rounded-lg border border-[#292929] text-sm text-neutral-300 hover:text-white hover:bg-[#1E1E1E] cursor-pointer"
            >
              Clear Completed
            </button>
          )}
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#FFD000] text-[#080808] text-sm font-bold hover:bg-[#FFDC40] cursor-pointer"
          >
            <Upload className="w-4 h-4" />
            Select Files
          </button>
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
        </div>
      </div>

      {/* Dropzone */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={handleDrop}
        onClick={() => fileInputRef.current?.click()}
        className={`rounded-2xl border-2 border-dashed p-8 text-center transition-all cursor-pointer ${
          dragging
            ? 'border-[#FFD000] bg-[#FFD000]/10'
            : 'border-[#292929] bg-[#111111] hover:border-[#FFD000]/50'
        }`}
      >
        <div className="w-12 h-12 rounded-xl bg-[#FFD000]/15 text-[#FFD000] flex items-center justify-center mx-auto mb-3">
          <CloudUpload className="w-6 h-6" />
        </div>
        <h3 className="font-display font-bold text-base text-white">
          Drag & drop files, click to browse, or press Ctrl + V to paste images
        </h3>
        <p className="text-xs text-neutral-400 mt-1.5 max-w-xl mx-auto">
          Supports images, large videos (MP4, MOV, MKV, AVI, WEBM), documents (PDF, DOCX, XLSX, PPTX, TXT), audio, archives, and general assets.
          {capabilities
            ? ` Chunk size: ${formatBytes(capabilities.maxChunkBytes, 0)} · Vault free space: ${formatBytes(capabilities.diskFreeBytes)}.`
            : ''}
        </p>
      </div>

      {/* Summary metrics */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {[
          { label: 'Waiting', value: stats.waiting, color: 'text-neutral-200' },
          { label: 'Uploading', value: stats.uploading, color: 'text-[#FFD000]' },
          { label: 'Paused', value: stats.paused, color: 'text-amber-300' },
          { label: 'Completed', value: stats.completed, color: 'text-emerald-300' },
          { label: 'Failed', value: stats.failed, color: 'text-red-300' },
          { label: 'Throughput', value: `${formatBytes(stats.totalSpeed)}/s`, color: 'text-white' },
        ].map((item) => (
          <div key={item.label} className="rounded-xl border border-[#292929] bg-[#151515] p-3.5">
            <div className="text-[11px] uppercase tracking-wider text-neutral-500">{item.label}</div>
            <div className={`font-display font-bold text-xl mt-1 ${item.color}`}>{item.value}</div>
          </div>
        ))}
      </div>

      {/* Queue list */}
      {uploads.length === 0 ? (
        <EmptyState
          icon={<CloudUpload className="w-6 h-6" />}
          title="No active uploads"
          description="Queue images, high-resolution videos, audio tracks, documents, or archives to monitor live chunked progress, speed, and resumability."
          actionLabel="Upload Files"
          onAction={() => fileInputRef.current?.click()}
        />
      ) : (
        <div className="rounded-2xl border border-[#292929] bg-[#151515] overflow-hidden divide-y divide-[#242424]">
          {uploads.map((task) => {
            const badge = STATUS_BADGE[task.status];
            return (
              <div key={task.id} className="p-4 flex flex-col gap-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2.5 flex-wrap">
                      <span className="font-medium text-sm text-white truncate max-w-[320px]">
                        {task.fileName}
                      </span>
                      <span className={`px-2 py-0.5 text-[11px] font-semibold rounded border ${badge.cls}`}>
                        {badge.label}
                      </span>
                      <span className="text-[11px] uppercase tracking-wider text-neutral-500">
                        {task.extension || task.category}
                      </span>
                    </div>
                    <div className="text-xs text-neutral-400 mt-1 flex items-center gap-3 flex-wrap">
                      <span>
                        {formatBytes(task.uploadedBytes)} / {formatBytes(task.totalBytes)}
                      </span>
                      <span>Chunks: {task.uploadedChunks.length}/{task.totalChunks}</span>
                      {task.status === 'uploading' && (
                        <>
                          <span className="text-[#FFD000] font-mono">
                            {formatBytes(task.speedBps)}/s
                          </span>
                          <span className="font-mono">
                            ETA {formatDuration(task.etaSec)}
                          </span>
                        </>
                      )}
                      {task.error && <span className="text-red-400">{task.error}</span>}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {(task.status === 'uploading' || task.status === 'waiting') && (
                      <button
                        type="button"
                        onClick={() => pauseUpload(task.id)}
                        title="Pause upload"
                        className="p-2 rounded-lg border border-[#292929] text-neutral-300 hover:text-white hover:bg-[#1E1E1E] cursor-pointer"
                      >
                        <Pause className="w-4 h-4" />
                      </button>
                    )}
                    {task.status === 'paused' && (
                      <button
                        type="button"
                        onClick={() => resumeUpload(task.id)}
                        title="Resume upload"
                        className="p-2 rounded-lg border border-[#FFD000]/40 text-[#FFD000] hover:bg-[#FFD000]/10 cursor-pointer"
                      >
                        <Play className="w-4 h-4" />
                      </button>
                    )}
                    {task.status === 'failed' && (
                      <button
                        type="button"
                        onClick={() => retryUpload(task.id)}
                        title="Retry upload"
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[#FFD000]/40 text-[#FFD000] text-xs font-semibold hover:bg-[#FFD000]/10 cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        Retry
                      </button>
                    )}
                    {task.status === 'completed' && (
                      <button
                        type="button"
                        onClick={() => setRoute(task.category === 'image' ? 'images' : task.category === 'video' ? 'videos' : 'files')}
                        className="px-2.5 py-1.5 rounded-lg border border-emerald-500/30 text-emerald-300 text-xs font-semibold hover:bg-emerald-500/10 cursor-pointer"
                      >
                        View
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => cancelUpload(task.id)}
                      title="Remove from queue"
                      className="p-2 rounded-lg border border-[#292929] text-neutral-400 hover:text-red-400 hover:border-red-500/40 cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Progress bar */}
                <div className="flex items-center gap-3">
                  <div className="flex-1 h-2 rounded-full bg-[#0C0C0C] overflow-hidden border border-[#242424]">
                    <div
                      className={`h-full transition-all duration-200 ${
                        task.status === 'failed'
                          ? 'bg-red-500'
                          : task.status === 'completed'
                          ? 'bg-emerald-400'
                          : task.status === 'paused'
                          ? 'bg-amber-400'
                          : 'bg-[#FFD000]'
                      }`}
                      style={{ width: `${Math.min(100, Math.max(0, task.progress))}%` }}
                    />
                  </div>
                  <span className="font-mono text-xs text-neutral-300 w-10 text-right">
                    {task.progress}%
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function StorageManagerPage() {
  const { mediaItems, profile, capabilities, refreshCapabilities, trashMediaItem, setRoute } = useVexora();
  const [refreshing, setRefreshing] = useState(false);

  const activeItems = useMemo(() => mediaItems.filter((m) => !m.isTrashed), [mediaItems]);
  const trashedItems = useMemo(() => mediaItems.filter((m) => m.isTrashed), [mediaItems]);

  const breakdown = useMemo(() => {
    const map: Record<MediaCategory, number> = {
      image: 0,
      video: 0,
      document: 0,
      audio: 0,
      archive: 0,
      other: 0,
    };
    for (const item of mediaItems) {
      map[item.category] = (map[item.category] || 0) + (item.sizeBytes || 0);
    }
    return map;
  }, [mediaItems]);

  const totalUsed = mediaItems.reduce((acc, m) => acc + (m.sizeBytes || 0), 0);
  const trashedBytes = trashedItems.reduce((acc, m) => acc + (m.sizeBytes || 0), 0);
  const configuredQuota =
    (profile?.storageQuotaBytes ?? 0) > 0
      ? profile!.storageQuotaBytes
      : capabilities?.defaultQuotaBytes || 0;
  const isDiskGoverned = configuredQuota <= 0;
  const effectiveCapacity = isDiskGoverned ? capabilities?.diskTotalBytes || 0 : configuredQuota;
  const availableBytes = isDiskGoverned
    ? capabilities?.diskFreeBytes || 0
    : Math.max(0, configuredQuota - totalUsed);
  const usagePct =
    effectiveCapacity > 0 ? Math.min(100, Math.round((totalUsed / effectiveCapacity) * 100)) : 0;

  const pieData = (['image', 'video', 'document', 'audio', 'archive', 'other'] as MediaCategory[])
    .map((key) => ({
      name: key.charAt(0).toUpperCase() + key.slice(1),
      value: breakdown[key],
      color: CATEGORY_COLORS[key],
    }))
    .filter((d) => d.value > 0);

  const barData = [
    { name: 'Images', bytes: breakdown.image, mb: Number((breakdown.image / (1024 * 1024)).toFixed(2)) },
    { name: 'Videos', bytes: breakdown.video, mb: Number((breakdown.video / (1024 * 1024)).toFixed(2)) },
    { name: 'Docs', bytes: breakdown.document, mb: Number((breakdown.document / (1024 * 1024)).toFixed(2)) },
    { name: 'Audio', bytes: breakdown.audio, mb: Number((breakdown.audio / (1024 * 1024)).toFixed(2)) },
    { name: 'Archives', bytes: breakdown.archive, mb: Number((breakdown.archive / (1024 * 1024)).toFixed(2)) },
    { name: 'Other', bytes: breakdown.other, mb: Number((breakdown.other / (1024 * 1024)).toFixed(2)) },
  ];

  const largestFiles = useMemo(
    () => [...activeItems].sort((a, b) => b.sizeBytes - a.sizeBytes).slice(0, 8),
    [activeItems]
  );

  const handleRefresh = async () => {
    setRefreshing(true);
    await Promise.all([refreshCapabilities(), checkFirebaseStorageAvailable(true)]);
    setRefreshing(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display font-extrabold text-2xl sm:text-3xl text-white tracking-tight">
            Storage Manager
          </h1>
          <p className="text-sm text-neutral-400 mt-1">
            Real-time vault usage, quota allocation, and underlying server volume capacity.
          </p>
        </div>
        <button
          type="button"
          onClick={handleRefresh}
          disabled={refreshing}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-[#292929] bg-[#151515] text-sm text-white hover:border-[#FFD000]/50 cursor-pointer disabled:opacity-60"
        >
          <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
          Refresh Capacity
        </button>
      </div>

      {usagePct >= 80 && (
        <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-amber-300 shrink-0 mt-0.5" />
          <div className="text-sm text-amber-100">
            <strong>Storage Alert:</strong> You are using {usagePct}% of your{' '}
            {isDiskGoverned ? 'server volume capacity' : 'allocated quota'}. Empty Trash or expand storage capacity when needed.
          </div>
        </div>
      )}

      {/* Primary KPI row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl border border-[#292929] bg-[#151515] p-5">
          <div className="flex items-center justify-between text-neutral-400 text-xs uppercase tracking-wider">
            <span>{isDiskGoverned ? 'Storage Policy' : 'Total Quota'}</span>
            <HardDrive className="w-4 h-4 text-[#FFD000]" />
          </div>
          <div className="font-display font-extrabold text-2xl text-white mt-2">
            {isDiskGoverned ? 'No App Cap' : formatBytes(configuredQuota)}
          </div>
          <div className="text-xs text-neutral-500 mt-1">
            {isDiskGoverned ? 'Bounded only by real disk free space' : 'Configurable account allocation'}
          </div>
        </div>
        <div className="rounded-2xl border border-[#292929] bg-[#151515] p-5">
          <div className="flex items-center justify-between text-neutral-400 text-xs uppercase tracking-wider">
            <span>Used Capacity</span>
            <Database className="w-4 h-4 text-[#FFD000]" />
          </div>
          <div className="font-display font-extrabold text-2xl text-[#FFD000] mt-2">
            {formatBytes(totalUsed)}
          </div>
          <div className="text-xs text-neutral-500 mt-1">
            {isDiskGoverned ? 'Original-quality vault files' : `${usagePct}% of quota used`}
          </div>
        </div>
        <div className="rounded-2xl border border-[#292929] bg-[#151515] p-5">
          <div className="flex items-center justify-between text-neutral-400 text-xs uppercase tracking-wider">
            <span>{isDiskGoverned ? 'Disk Available' : 'Available Quota'}</span>
            <ShieldCheck className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="font-display font-extrabold text-2xl text-white mt-2">
            {formatBytes(availableBytes)}
          </div>
          <div className="text-xs text-neutral-500 mt-1">{formatBytes(trashedBytes)} recoverable in Trash</div>
        </div>
        <div className="rounded-2xl border border-[#292929] bg-[#151515] p-5">
          <div className="flex items-center justify-between text-neutral-400 text-xs uppercase tracking-wider">
            <span>Server Volume</span>
            <Archive className="w-4 h-4 text-neutral-300" />
          </div>
          <div className="font-display font-extrabold text-2xl text-white mt-2">
            {capabilities ? formatBytes(capabilities.diskFreeBytes) : '—'}
          </div>
          <div className="text-xs text-neutral-500 mt-1">
            {capabilities ? `free of ${formatBytes(capabilities.diskTotalBytes)} total` : 'Checking server...'}
          </div>
        </div>
      </div>

      {/* Linear Capacity Meter */}
      <div className="rounded-2xl border border-[#292929] bg-[#151515] p-5 space-y-3">
        <div className="flex items-center justify-between text-sm">
          <span className="font-semibold text-white">
            {isDiskGoverned ? 'Your Usage vs Server Volume' : 'Quota Utilization'}
          </span>
          <span className="font-mono text-neutral-300">
            {formatBytes(totalUsed)} / {formatBytes(effectiveCapacity)} ({usagePct}%)
          </span>
        </div>
        <div className="h-3 rounded-full bg-[#0A0A0A] overflow-hidden border border-[#242424]">
          <div
            className="h-full bg-[#FFD000] transition-all duration-300"
            style={{ width: `${usagePct}%` }}
          />
        </div>
        <p className="text-xs text-neutral-400 leading-relaxed">
          Active driver:{' '}
          <strong className="text-white">
            {capabilities?.provider || 'Checking storage provider...'}
          </strong>
          . VEXORA preserves original-quality files with separate thumbnails and resumable transfers.
          Storage capacity reflects real underlying volume space — never overstated as unlimited.
        </p>
      </div>

      {capabilities && capabilities.storageMode !== 'firebase_storage' && (
        <div className="rounded-2xl border border-amber-500/35 bg-amber-500/10 p-5 flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-amber-300 shrink-0 mt-0.5" />
          <div className="text-xs sm:text-sm text-amber-100/95 space-y-1.5 leading-relaxed">
            <div className="font-semibold text-amber-200">
              {capabilities.firebaseStorageReady
                ? 'Passcode Session Uses Server Volume Fallback'
                : 'Cloud Storage Bucket Not Activated Yet'}
            </div>
            <p className="text-amber-100/85">
              {capabilities.persistenceNotice ||
                'Uploads currently use the local server volume fallback with resumable chunks. Do not rely on temporary container disk as permanent multi-server cloud storage.'}
            </p>
            {!capabilities.firebaseStorageReady && capabilities.firebaseStorageBucket && (
              <p className="text-amber-200/90">
                To enable permanent scalable cloud storage without extra environment variables: open{' '}
                <strong>Firebase Console &rarr; Storage &rarr; Get started</strong> for bucket{' '}
                <code className="px-1.5 py-0.5 rounded bg-black/40 text-[#FFD000]">
                  {capabilities.firebaseStorageBucket}
                </code>
                , then paste and publish the included <code className="px-1.5 py-0.5 rounded bg-black/40 text-white">storage.rules</code> file.
                Google Sign-In uploads will automatically switch to Firebase Cloud Storage.
              </p>
            )}
          </div>
        </div>
      )}

      {/* Charts & Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-2xl border border-[#292929] bg-[#151515] p-5">
          <h3 className="font-display font-bold text-base text-white mb-4">Storage by Category</h3>
          <div className="h-60">
            {pieData.length === 0 ? (
              <div className="h-full flex items-center justify-center text-sm text-neutral-500">
                Upload files to see live storage distribution.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={pieData}
                    dataKey="value"
                    nameKey="name"
                    innerRadius={60}
                    outerRadius={88}
                    paddingAngle={3}
                  >
                    {pieData.map((entry) => (
                      <Cell key={entry.name} fill={entry.color} stroke="#080808" strokeWidth={2} />
                    ))}
                  </Pie>
                  <Tooltip
                    formatter={(value: unknown) => formatBytes(Number(value))}
                    contentStyle={{
                      backgroundColor: '#111111',
                      borderColor: '#292929',
                      borderRadius: '10px',
                      color: '#fff',
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
            )}
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 mt-4">
            {[
              { label: 'Images', icon: <ImageIcon className="w-3.5 h-3.5 text-[#FFD000]" />, bytes: breakdown.image },
              { label: 'Videos', icon: <Film className="w-3.5 h-3.5 text-white" />, bytes: breakdown.video },
              { label: 'Documents', icon: <FileText className="w-3.5 h-3.5 text-neutral-400" />, bytes: breakdown.document },
              { label: 'Audio', icon: <Music className="w-3.5 h-3.5 text-amber-400" />, bytes: breakdown.audio },
              { label: 'Archives', icon: <FileArchive className="w-3.5 h-3.5 text-neutral-500" />, bytes: breakdown.archive },
              { label: 'Other', icon: <Database className="w-3.5 h-3.5 text-neutral-600" />, bytes: breakdown.other },
            ].map((row) => (
              <div key={row.label} className="rounded-lg border border-[#242424] bg-[#101010] p-2.5">
                <div className="flex items-center gap-1.5 text-xs text-neutral-400">
                  {row.icon}
                  {row.label}
                </div>
                <div className="font-mono text-sm font-semibold text-white mt-1">{formatBytes(row.bytes)}</div>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-2xl border border-[#292929] bg-[#151515] p-5">
          <h3 className="font-display font-bold text-base text-white mb-4">Category Size Comparison (MB)</h3>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={barData} margin={{ top: 8, right: 8, left: -10, bottom: 0 }}>
                <XAxis dataKey="name" stroke="#737373" fontSize={12} tickLine={false} />
                <YAxis stroke="#737373" fontSize={12} tickLine={false} />
                <Tooltip
                  formatter={(value: unknown) => `${Number(value).toFixed(2)} MB`}
                  contentStyle={{
                    backgroundColor: '#111111',
                    borderColor: '#292929',
                    borderRadius: '10px',
                    color: '#fff',
                  }}
                />
                <Bar dataKey="mb" fill="#FFD000" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Largest files */}
      <div className="rounded-2xl border border-[#292929] bg-[#151515] overflow-hidden">
        <div className="px-5 py-4 border-b border-[#242424] flex items-center justify-between">
          <h3 className="font-display font-bold text-base text-white">Largest Files</h3>
          <button
            type="button"
            onClick={() => setRoute('trash')}
            className="text-xs text-[#FFD000] hover:underline cursor-pointer"
          >
            Manage Trash ({trashedItems.length})
          </button>
        </div>
        {largestFiles.length === 0 ? (
          <div className="p-8 text-center text-sm text-neutral-500">No files in your cloud vault yet.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-[#101010] text-[11px] uppercase tracking-wider text-neutral-500">
                <tr>
                  <th className="px-5 py-3">File Name</th>
                  <th className="px-5 py-3">Category</th>
                  <th className="px-5 py-3">Size</th>
                  <th className="px-5 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#242424]">
                {largestFiles.map((item) => (
                  <tr key={item.id} className="hover:bg-[#1B1B1B]">
                    <td className="px-5 py-3 text-white font-medium max-w-[320px] truncate">{item.name}</td>
                    <td className="px-5 py-3 text-neutral-400 capitalize">{item.category}</td>
                    <td className="px-5 py-3 font-mono text-[#FFD000]">{formatBytes(item.sizeBytes)}</td>
                    <td className="px-5 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => void trashMediaItem(item)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#292929] text-xs text-neutral-300 hover:text-red-400 hover:border-red-500/40 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Trash
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

export function BackupCenterPage() {
  const {
    isAuthenticated,
    idToken,
    mediaItems,
    folders,
    collections,
    prompts,
    backups,
    recordBackup,
    logActivity,
    addNotification,
    toast,
  } = useVexora();

  const [label, setLabel] = useState('');
  const [includeSmallFiles, setIncludeSmallFiles] = useState(true);
  const [creating, setCreating] = useState(false);

  const sortedBackups = useMemo(
    () =>
      [...backups].sort((a, b) => {
        const ta = (a.createdAt as { toMillis?: () => number } | undefined)?.toMillis?.() || 0;
        const tb = (b.createdAt as { toMillis?: () => number } | undefined)?.toMillis?.() || 0;
        return tb - ta;
      }),
    [backups]
  );

  const handleCreateBackup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAuthenticated) return;
    setCreating(true);
    try {
      const token = await getAuthToken();
      const backupLabel = label.trim() || `VEXORA Backup ${new Date().toLocaleDateString()}`;
      const manifest = {
        exportedAt: new Date().toISOString(),
        mediaItems: mediaItems.map(({ id, name, category, mimeType, sizeBytes, storageKey, sha256, folderId, tags, isFavorite, isTrashed }) => ({
          id,
          name,
          category,
          mimeType,
          sizeBytes,
          storageKey,
          sha256,
          folderId,
          tags,
          isFavorite,
          isTrashed,
        })),
        folders: folders.map(({ id, name, parentId, color, icon, description }) => ({
          id,
          name,
          parentId,
          color,
          icon,
          description,
        })),
        collections: collections.map(({ id, name, description, visibility, itemIds, promptIds }) => ({
          id,
          name,
          description,
          visibility,
          itemIds,
          promptIds,
        })),
        prompts: prompts.map(({ id, title, content, category, tags, isFavorite }) => ({
          id,
          title,
          content,
          category,
          tags,
          isFavorite,
        })),
      };

      const res = await fetch('/api/storage/backup/create', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          label: backupLabel,
          manifest,
          includeSmallFiles,
        }),
      });
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(err.error || 'Backup creation failed.');
      }
      const result = (await res.json()) as {
        backupId: string;
        label: string;
        sizeBytes: number;
        includedFileCount: number;
        downloadPath: string;
      };

      await recordBackup({
        backupId: result.backupId,
        label: result.label,
        status: 'completed',
        itemCount: mediaItems.length + folders.length + collections.length + prompts.length,
        sizeBytes: result.sizeBytes,
        downloadPath: result.downloadPath,
      });
      await logActivity('Created Backup', result.label, 'backup', `${formatBytes(result.sizeBytes)} ZIP`);
      await addNotification('Backup ready', `"${result.label}" archive (${formatBytes(result.sizeBytes)}) is ready to download.`, 'backup', 'success');
      toast('Backup archive created', 'success');
      setLabel('');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Backup failed.';
      toast(msg, 'error');
    } finally {
      setCreating(false);
    }
  };

  const handleExportJson = () => {
    const payload = {
      platform: 'VEXORA ULTIMATE',
      exportedAt: new Date().toISOString(),
      mediaItems,
      folders,
      collections,
      prompts,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `vexora-manifest-${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    toast('JSON manifest exported', 'success');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display font-extrabold text-2xl sm:text-3xl text-white tracking-tight">
            Backup Center
          </h1>
          <p className="text-sm text-neutral-400 mt-1">
            Generate downloadable ZIP snapshots containing your workspace manifest and eligible vault files.
          </p>
        </div>
        <button
          type="button"
          onClick={handleExportJson}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-[#292929] bg-[#151515] text-sm text-white hover:border-[#FFD000]/50 cursor-pointer"
        >
          <Download className="w-4 h-4" />
          Export JSON Manifest
        </button>
      </div>

      {/* Create Backup Form */}
      <form onSubmit={handleCreateBackup} className="rounded-2xl border border-[#292929] bg-[#151515] p-6 space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
          <div className="md:col-span-2 space-y-1.5">
            <label className="text-xs uppercase tracking-wider text-neutral-400">Backup Label</label>
            <input
              type="text"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="e.g., Q4 Campaign Snapshot"
              className="w-full px-3.5 py-2.5 rounded-lg bg-[#0D0D0D] border border-[#292929] text-sm text-white placeholder:text-neutral-600 focus:outline-none focus:border-[#FFD000]"
            />
          </div>
          <button
            type="submit"
            disabled={creating}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-[#FFD000] text-[#080808] text-sm font-bold hover:bg-[#FFDC40] disabled:opacity-60 cursor-pointer"
          >
            {creating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Archive className="w-4 h-4" />}
            {creating ? 'Building ZIP...' : 'Create Backup Archive'}
          </button>
        </div>
        <label className="flex items-center gap-2.5 text-sm text-neutral-300 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={includeSmallFiles}
            onChange={(e) => setIncludeSmallFiles(e.target.checked)}
            className="accent-[#FFD000] w-4 h-4"
          />
          Include original vault files up to 10 MB each (50 MB max bundle cap for fast ZIP download)
        </label>
      </form>

      {/* Backup history */}
      {sortedBackups.length === 0 ? (
        <EmptyState
          icon={<Archive className="w-6 h-6" />}
          title="No backups yet"
          description="Create your first snapshot archive to keep a downloadable backup of your metadata, folders, prompts, and small media files."
        />
      ) : (
        <div className="rounded-2xl border border-[#292929] bg-[#151515] overflow-hidden divide-y divide-[#242424]">
          {sortedBackups.map((bk) => {
            const dlUrl =
              bk.downloadPath && idToken
                ? `${bk.downloadPath}?token=${encodeURIComponent(idToken)}`
                : undefined;
            return (
              <div key={bk.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2.5">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                    <span className="font-semibold text-sm text-white truncate">{bk.label}</span>
                  </div>
                  <div className="text-xs text-neutral-400 mt-1 flex items-center gap-3 flex-wrap">
                    <span>{bk.itemCount} records</span>
                    <span className="font-mono">{formatBytes(bk.sizeBytes)}</span>
                    <span>{formatTimestamp(bk.createdAt)}</span>
                  </div>
                </div>
                {dlUrl && (
                  <a
                    href={dlUrl}
                    download
                    className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#FFD000]/40 bg-[#FFD000]/10 text-[#FFD000] text-xs font-bold hover:bg-[#FFD000]/20 shrink-0"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Download ZIP
                  </a>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
