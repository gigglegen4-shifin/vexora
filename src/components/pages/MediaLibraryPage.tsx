import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Archive,
  Check,
  Download,
  FileAudio,
  FileText,
  Folder as FolderIcon,
  Grid,
  Heart,
  Image as ImageIcon,
  Layers,
  LayoutGrid,
  List,
  Maximize2,
  Play,
  RotateCw,
  Search,
  Share2,
  Tag,
  Trash2,
  UploadCloud,
  Video,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useVexora } from '../../context/VexoraContext';
import { MediaCategory, MediaItem, formatBytes, formatDuration, formatTimestamp } from '../../types/vexora';
import { ConfirmModal, EmptyState, VaultImage } from '../ui/VexoraBrand';
import { ShareModal } from '../modals/ShareModal';

type ViewMode = 'grid' | 'list' | 'masonry' | 'large';
type SortMode = 'newest' | 'oldest' | 'name' | 'largest' | 'smallest';

interface MediaLibraryPageProps {
  mode: 'images' | 'videos' | 'files' | 'favorites' | 'recent';
}

export function MediaLibraryPage({ mode }: MediaLibraryPageProps) {
  const {
    mediaItems,
    folders,
    collections,
    globalSearch,
    enqueueUploads,
    updateMediaItem,
    trashMediaItem,
    updateCollection,
    getFileUrl,
    logActivity,
    toast,
  } = useVexora();

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [localSearch, setLocalSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | MediaCategory>('all');
  const [folderFilter, setFolderFilter] = useState<string>('all');
  const [sortMode, setSortMode] = useState<SortMode>('newest');
  const [viewMode, setViewMode] = useState<ViewMode>(mode === 'files' ? 'list' : 'grid');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  const [previewItem, setPreviewItem] = useState<MediaItem | null>(null);
  const [shareItem, setShareItem] = useState<MediaItem | null>(null);
  const [trashConfirmItem, setTrashConfirmItem] = useState<MediaItem | null>(null);
  const [zoom, setZoom] = useState(1);
  const [rotation, setRotation] = useState(0);

  // Edit state inside preview modal
  const [editName, setEditName] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [editTags, setEditTags] = useState('');
  const [editFolder, setEditFolder] = useState('');
  const [bulkFolder, setBulkFolder] = useState('');
  const [bulkCollection, setBulkCollection] = useState('');

  useEffect(() => {
    setSelectedIds(new Set());
    setViewMode(mode === 'files' ? 'list' : 'grid');
  }, [mode]);

  useEffect(() => {
    if (!previewItem) return;
    setEditName(previewItem.name);
    setEditDesc(previewItem.description || '');
    setEditTags((previewItem.tags || []).join(', '));
    setEditFolder(previewItem.folderId || '');
    setZoom(1);
    setRotation(0);
    void updateMediaItem(previewItem.id, { lastOpenedAt: new Date().toISOString() });
  }, [previewItem, updateMediaItem]);

  // Duplicate SHA-256 detection map
  const duplicateHashes = useMemo(() => {
    const counts = new Map<string, number>();
    for (const m of mediaItems) {
      if (m.isTrashed || !m.sha256) continue;
      counts.set(m.sha256, (counts.get(m.sha256) || 0) + 1);
    }
    return new Set(Array.from(counts.entries()).filter(([, c]) => c > 1).map(([h]) => h));
  }, [mediaItems]);

  const activeFolders = useMemo(() => folders.filter((f) => !f.isTrashed), [folders]);
  const activeCollections = useMemo(() => collections.filter((c) => !c.isTrashed), [collections]);

  const filteredItems = useMemo(() => {
    const q = (localSearch || globalSearch).trim().toLowerCase();
    let list = mediaItems.filter((m) => !m.isTrashed);

    if (mode === 'images') list = list.filter((m) => m.category === 'image');
    if (mode === 'videos') list = list.filter((m) => m.category === 'video');
    if (mode === 'favorites') list = list.filter((m) => m.isFavorite);
    if (mode === 'files' && typeFilter !== 'all') list = list.filter((m) => m.category === typeFilter);
    if (folderFilter !== 'all') list = list.filter((m) => (m.folderId || '') === folderFilter);

    if (q) {
      list = list.filter(
        (m) =>
          m.name.toLowerCase().includes(q) ||
          (m.description || '').toLowerCase().includes(q) ||
          (m.extension || '').toLowerCase().includes(q) ||
          (m.tags || []).some((t) => t.toLowerCase().includes(q))
      );
    }

    const getTime = (v: unknown) => {
      if (!v) return 0;
      if (typeof v === 'object' && v !== null && 'toDate' in v && typeof (v as { toDate: () => Date }).toDate === 'function') {
        return (v as { toDate: () => Date }).toDate().getTime();
      }
      if (typeof v === 'string') return new Date(v).getTime() || 0;
      return 0;
    };

    const sorted = [...list];
    if (mode === 'recent') {
      sorted.sort((a, b) => Math.max(getTime(b.lastOpenedAt), getTime(b.createdAt)) - Math.max(getTime(a.lastOpenedAt), getTime(a.createdAt)));
    } else if (sortMode === 'newest') {
      sorted.sort((a, b) => getTime(b.createdAt) - getTime(a.createdAt));
    } else if (sortMode === 'oldest') {
      sorted.sort((a, b) => getTime(a.createdAt) - getTime(b.createdAt));
    } else if (sortMode === 'name') {
      sorted.sort((a, b) => a.name.localeCompare(b.name));
    } else if (sortMode === 'largest') {
      sorted.sort((a, b) => b.sizeBytes - a.sizeBytes);
    } else if (sortMode === 'smallest') {
      sorted.sort((a, b) => a.sizeBytes - b.sizeBytes);
    }
    return sorted;
  }, [mediaItems, mode, typeFilter, folderFilter, localSearch, globalSearch, sortMode]);

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectAll = () => {
    if (selectedIds.size === filteredItems.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(filteredItems.map((m) => m.id)));
    }
  };

  const handleSaveDetails = async () => {
    if (!previewItem) return;
    const cleanTags = editTags
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean)
      .slice(0, 25);
    await updateMediaItem(previewItem.id, {
      name: editName.trim().slice(0, 240) || previewItem.name,
      description: editDesc.slice(0, 1500),
      tags: cleanTags,
      folderId: editFolder,
    });
    setPreviewItem({ ...previewItem, name: editName.trim() || previewItem.name, description: editDesc, tags: cleanTags, folderId: editFolder });
    toast('Details saved', 'success');
  };

  const handleBulkTrash = async () => {
    const items = filteredItems.filter((m) => selectedIds.has(m.id));
    await Promise.all(items.map((m) => trashMediaItem(m)));
    setSelectedIds(new Set());
  };

  const handleBulkMove = async () => {
    if (!bulkFolder && bulkFolder !== '__root__') return;
    const targetFolder = bulkFolder === '__root__' ? '' : bulkFolder;
    await Promise.all(Array.from(selectedIds).map((id) => updateMediaItem(id, { folderId: targetFolder })));
    setSelectedIds(new Set());
    setBulkFolder('');
    toast('Moved selected files', 'success');
  };

  const handleBulkAddCollection = async () => {
    const col = activeCollections.find((c) => c.id === bulkCollection);
    if (!col) return;
    const merged = Array.from(new Set([...(col.itemIds || []), ...Array.from(selectedIds)])).slice(0, 200);
    await updateCollection(col.id, { itemIds: merged });
    setSelectedIds(new Set());
    setBulkCollection('');
    toast(`Added to "${col.name}"`, 'success');
  };

  const handleBulkDownload = () => {
    filteredItems
      .filter((m) => selectedIds.has(m.id))
      .forEach((m, idx) => {
        window.setTimeout(() => {
          const a = document.createElement('a');
          a.href = getFileUrl(m.storageKey, true);
          a.download = m.name;
          document.body.appendChild(a);
          a.click();
          a.remove();
        }, idx * 250);
      });
    void logActivity('Bulk Download', `${selectedIds.size} files`, mode);
  };

  const pageMeta = {
    images: {
      title: 'Image Library',
      subtitle: 'Original-quality storage with instant thumbnails, zoom/rotate inspection, and duplicate detection.',
      accept: 'image/*',
      icon: ImageIcon,
    },
    videos: {
      title: 'Video Library',
      subtitle: 'Stream large videos smoothly with HTTP Range playback and continue-watching tracking.',
      accept: 'video/*',
      icon: Video,
    },
    files: {
      title: 'All Files Manager',
      subtitle: 'Images, videos, PDFs, Office docs, audio, archives, and creative source files in one vault.',
      accept: undefined,
      icon: FolderIcon,
    },
    favorites: {
      title: 'Favorites',
      subtitle: 'Your starred images, videos, and important project files.',
      accept: undefined,
      icon: Heart,
    },
    recent: {
      title: 'Recent Activity',
      subtitle: 'Recently uploaded and recently opened items across your workspace.',
      accept: undefined,
      icon: Maximize2,
    },
  }[mode];

  const renderCategoryIcon = (category: MediaCategory) => {
    if (category === 'image') return <ImageIcon className="w-5 h-5 text-[#FFD000]" />;
    if (category === 'video') return <Video className="w-5 h-5 text-[#FFD000]" />;
    if (category === 'audio') return <FileAudio className="w-5 h-5 text-[#FFD000]" />;
    if (category === 'archive') return <Archive className="w-5 h-5 text-[#FFD000]" />;
    return <FileText className="w-5 h-5 text-[#FFD000]" />;
  };

  const continueWatching = useMemo(
    () =>
      mode === 'videos'
        ? filteredItems.filter((v) => (v.watchProgressSec || 0) > 2).slice(0, 3)
        : [],
    [mode, filteredItems]
  );

  return (
    <div className="space-y-6">
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept={pageMeta.accept}
        className="hidden"
        onChange={(e) => {
          if (e.target.files?.length) enqueueUploads(e.target.files);
          e.target.value = '';
        }}
      />

      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display font-extrabold text-2xl sm:text-3xl text-white tracking-tight">
            {pageMeta.title}
          </h1>
          <p className="text-sm text-neutral-400 mt-1">{pageMeta.subtitle}</p>
        </div>

        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-[#FFD000] text-[#080808] text-sm font-bold hover:bg-[#FFDC40] transition-colors cursor-pointer shrink-0"
        >
          <UploadCloud className="w-4 h-4" />
          <span>Upload {mode === 'images' ? 'Images' : mode === 'videos' ? 'Videos' : 'Files'}</span>
        </button>
      </div>

      {/* Continue Watching Strip (Videos) */}
      {continueWatching.length > 0 && (
        <section className="rounded-2xl border border-[#292929] bg-[#151515] p-5">
          <h2 className="font-display font-bold text-sm text-white mb-3">Continue Watching</h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {continueWatching.map((vid) => {
              const pct = vid.durationSec
                ? Math.min(100, Math.round(((vid.watchProgressSec || 0) / vid.durationSec) * 100))
                : 15;
              return (
                <button
                  key={vid.id}
                  type="button"
                  onClick={() => setPreviewItem(vid)}
                  className="flex items-center gap-3 p-2.5 rounded-xl bg-[#101010] border border-[#242424] hover:border-[#FFD000]/50 text-left cursor-pointer"
                >
                  <div className="w-24 aspect-video rounded-lg overflow-hidden bg-black shrink-0 relative">
                    <VaultImage
                      storageKey={vid.storageKey}
                      hasThumbnail={vid.hasThumbnail}
                      alt={vid.name}
                      className="w-full h-full object-cover"
                      fallbackIcon={<Video className="w-4 h-4" />}
                    />
                    <div className="absolute bottom-0 left-0 right-0 h-1 bg-white/20">
                      <div className="h-full bg-[#FFD000]" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold text-white truncate">{vid.name}</p>
                    <p className="text-[11px] font-mono text-neutral-400 mt-0.5">
                      {formatDuration(vid.watchProgressSec)} / {formatDuration(vid.durationSec)}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Filter & View Toolbar */}
      <div className="rounded-xl border border-[#292929] bg-[#151515] p-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 flex-1">
          <div className="relative min-w-[200px] flex-1 max-w-xs">
            <Search className="w-3.5 h-3.5 text-neutral-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={localSearch}
              onChange={(e) => setLocalSearch(e.target.value)}
              placeholder="Filter by name or tag…"
              className="w-full h-9 pl-8 pr-3 rounded-lg bg-[#0D0D0D] border border-[#292929] text-xs text-white focus:outline-none focus:border-[#FFD000]"
            />
          </div>

          {mode === 'files' && (
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value as 'all' | MediaCategory)}
              className="h-9 rounded-lg bg-[#0D0D0D] border border-[#292929] px-3 text-xs text-white focus:outline-none focus:border-[#FFD000]"
            >
              <option value="all">All Types</option>
              <option value="image">Images</option>
              <option value="video">Videos</option>
              <option value="document">Documents</option>
              <option value="audio">Audio</option>
              <option value="archive">Archives</option>
              <option value="other">Other</option>
            </select>
          )}

          <select
            value={folderFilter}
            onChange={(e) => setFolderFilter(e.target.value)}
            className="h-9 rounded-lg bg-[#0D0D0D] border border-[#292929] px-3 text-xs text-white focus:outline-none focus:border-[#FFD000]"
          >
            <option value="all">All Folders</option>
            <option value="">Root (Unfiled)</option>
            {activeFolders.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name}
              </option>
            ))}
          </select>

          <select
            value={sortMode}
            onChange={(e) => setSortMode(e.target.value as SortMode)}
            className="h-9 rounded-lg bg-[#0D0D0D] border border-[#292929] px-3 text-xs text-white focus:outline-none focus:border-[#FFD000]"
          >
            <option value="newest">Newest First</option>
            <option value="oldest">Oldest First</option>
            <option value="name">Name (A–Z)</option>
            <option value="largest">Largest Size</option>
            <option value="smallest">Smallest Size</option>
          </select>
        </div>

        <div className="flex items-center gap-2">
          {filteredItems.length > 0 && (
            <button
              type="button"
              onClick={toggleSelectAll}
              className="h-9 px-3 rounded-lg border border-[#292929] bg-[#0D0D0D] text-xs font-medium text-neutral-300 hover:text-white cursor-pointer"
            >
              {selectedIds.size === filteredItems.length ? 'Clear Selection' : 'Select All'}
            </button>
          )}

          <div className="inline-flex items-center p-1 rounded-lg bg-[#0D0D0D] border border-[#292929]">
            {(
              [
                { id: 'grid', icon: Grid, label: 'Grid' },
                { id: 'list', icon: List, label: 'List' },
                { id: 'masonry', icon: LayoutGrid, label: 'Masonry' },
                { id: 'large', icon: Maximize2, label: 'Large' },
              ] as const
            ).map((v) => {
              const Icon = v.icon;
              return (
                <button
                  key={v.id}
                  type="button"
                  title={v.label}
                  aria-label={`${v.label} view`}
                  onClick={() => setViewMode(v.id)}
                  className={`p-1.5 rounded-md cursor-pointer ${
                    viewMode === v.id ? 'bg-[#FFD000] text-[#080808]' : 'text-neutral-400 hover:text-white'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Bulk Action Bar */}
      {selectedIds.size > 0 && (
        <div className="rounded-xl border border-[#FFD000]/40 bg-[#1B1805] px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <span className="text-xs font-bold text-[#FFD000] font-mono tabular-nums">
            {selectedIds.size} selected
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={bulkFolder}
              onChange={(e) => setBulkFolder(e.target.value)}
              className="h-8 rounded-lg bg-[#0D0D0D] border border-[#292929] px-2 text-xs text-white"
            >
              <option value="">Move to folder…</option>
              <option value="__root__">Root</option>
              {activeFolders.map((f) => (
                <option key={f.id} value={f.id}>{f.name}</option>
              ))}
            </select>
            {bulkFolder && (
              <button type="button" onClick={handleBulkMove} className="h-8 px-3 rounded-lg bg-[#FFD000] text-[#080808] text-xs font-bold cursor-pointer">
                Move
              </button>
            )}

            {activeCollections.length > 0 && (
              <>
                <select
                  value={bulkCollection}
                  onChange={(e) => setBulkCollection(e.target.value)}
                  className="h-8 rounded-lg bg-[#0D0D0D] border border-[#292929] px-2 text-xs text-white"
                >
                  <option value="">Add to collection…</option>
                  {activeCollections.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
                {bulkCollection && (
                  <button type="button" onClick={handleBulkAddCollection} className="h-8 px-3 rounded-lg bg-[#FFD000] text-[#080808] text-xs font-bold cursor-pointer">
                    Add
                  </button>
                )}
              </>
            )}

            <button
              type="button"
              onClick={handleBulkDownload}
              className="h-8 px-3 rounded-lg border border-[#292929] bg-[#151515] text-xs font-medium text-white hover:border-[#FFD000]/60 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Download
            </button>
            <button
              type="button"
              onClick={handleBulkTrash}
              className="h-8 px-3 rounded-lg bg-red-500/20 border border-red-500/40 text-xs font-medium text-red-300 hover:bg-red-500/30 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Trash
            </button>
          </div>
        </div>
      )}

      {/* Content Area */}
      {filteredItems.length === 0 ? (
        <EmptyState
          icon={<pageMeta.icon className="w-6 h-6" />}
          title={`No ${mode === 'favorites' ? 'favorites' : mode} found`}
          description="Upload files or drag and drop anywhere on the page to start filling your cloud vault."
          actionLabel="Upload Now"
          onAction={() => fileInputRef.current?.click()}
        />
      ) : viewMode === 'list' ? (
        <div className="rounded-2xl border border-[#292929] bg-[#151515] overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[680px]">
            <thead>
              <tr className="border-b border-[#242424] text-[11px] uppercase tracking-wider text-neutral-500">
                <th className="py-3 pl-4 w-10">
                  <input
                    type="checkbox"
                    checked={selectedIds.size === filteredItems.length && filteredItems.length > 0}
                    onChange={toggleSelectAll}
                    className="accent-[#FFD000]"
                  />
                </th>
                <th className="py-3 pr-4">Name</th>
                <th className="py-3 px-4">Type</th>
                <th className="py-3 px-4 text-right">Size</th>
                <th className="py-3 px-4">Modified</th>
                <th className="py-3 pr-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#202020] text-sm">
              {filteredItems.map((item) => {
                const isDup = item.sha256 && duplicateHashes.has(item.sha256);
                return (
                  <tr key={item.id} className="hover:bg-[#1B1B1B] transition-colors">
                    <td className="py-2.5 pl-4">
                      <input
                        type="checkbox"
                        checked={selectedIds.has(item.id)}
                        onChange={() => toggleSelect(item.id)}
                        className="accent-[#FFD000]"
                      />
                    </td>
                    <td className="py-2.5 pr-4">
                      <button
                        type="button"
                        onClick={() => setPreviewItem(item)}
                        className="flex items-center gap-3 text-left max-w-md cursor-pointer group"
                      >
                        <div className="w-9 h-9 rounded-lg overflow-hidden bg-[#0E0E0E] border border-[#242424] shrink-0 flex items-center justify-center">
                          {item.category === 'image' || item.category === 'video' ? (
                            <VaultImage
                              storageKey={item.storageKey}
                              hasThumbnail={item.hasThumbnail}
                              alt={item.name}
                              className="w-full h-full object-cover"
                              fallbackIcon={renderCategoryIcon(item.category)}
                            />
                          ) : (
                            renderCategoryIcon(item.category)
                          )}
                        </div>
                        <div className="min-w-0">
                          <span className="block text-sm font-medium text-white group-hover:text-[#FFD000] truncate">
                            {item.name}
                          </span>
                          {isDup && (
                            <span className="text-[10px] text-amber-400">Duplicate checksum</span>
                          )}
                        </div>
                      </button>
                    </td>
                    <td className="py-2.5 px-4 text-xs text-neutral-400 uppercase font-mono">
                      {item.extension || item.category}
                    </td>
                    <td className="py-2.5 px-4 text-xs text-neutral-300 text-right font-mono tabular-nums">
                      {formatBytes(item.sizeBytes)}
                    </td>
                    <td className="py-2.5 px-4 text-xs text-neutral-400 whitespace-nowrap">
                      {formatTimestamp(item.createdAt)}
                    </td>
                    <td className="py-2.5 pr-4 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => void updateMediaItem(item.id, { isFavorite: !item.isFavorite })}
                          aria-label="Toggle favorite"
                          className="p-1.5 rounded-md hover:bg-[#252525] cursor-pointer"
                        >
                          <Heart className={`w-3.5 h-3.5 ${item.isFavorite ? 'text-[#FFD000] fill-[#FFD000]' : 'text-neutral-400'}`} />
                        </button>
                        <button
                          type="button"
                          onClick={() => setShareItem(item)}
                          aria-label="Share"
                          className="p-1.5 rounded-md hover:bg-[#252525] text-neutral-400 hover:text-white cursor-pointer"
                        >
                          <Share2 className="w-3.5 h-3.5" />
                        </button>
                        <a
                          href={getFileUrl(item.storageKey, true)}
                          download={item.name}
                          aria-label="Download"
                          className="p-1.5 rounded-md hover:bg-[#252525] text-neutral-400 hover:text-[#FFD000]"
                        >
                          <Download className="w-3.5 h-3.5" />
                        </a>
                        <button
                          type="button"
                          onClick={() => setTrashConfirmItem(item)}
                          aria-label="Move to trash"
                          className="p-1.5 rounded-md hover:bg-red-500/20 text-neutral-400 hover:text-red-400 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <div
          className={
            viewMode === 'large'
              ? 'grid grid-cols-1 md:grid-cols-2 gap-5'
              : viewMode === 'masonry'
              ? 'columns-1 sm:columns-2 lg:columns-3 xl:columns-4 gap-4 space-y-4'
              : 'grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4'
          }
        >
          {filteredItems.map((item) => {
            const selected = selectedIds.has(item.id);
            const isDup = item.sha256 && duplicateHashes.has(item.sha256);
            return (
              <div
                key={item.id}
                className={`group relative rounded-2xl border bg-[#151515] overflow-hidden break-inside-avoid vx-card-hover ${
                  selected ? 'border-[#FFD000] ring-1 ring-[#FFD000]/40' : 'border-[#292929]'
                }`}
              >
                {/* Select checkbox */}
                <button
                  type="button"
                  aria-label={`Select ${item.name}`}
                  onClick={() => toggleSelect(item.id)}
                  className={`absolute top-2.5 left-2.5 z-10 w-6 h-6 rounded-md border flex items-center justify-center transition-opacity cursor-pointer ${
                    selected
                      ? 'bg-[#FFD000] border-[#FFD000] text-[#080808] opacity-100'
                      : 'bg-black/60 border-white/30 text-transparent opacity-0 group-hover:opacity-100'
                  }`}
                >
                  <Check className="w-3.5 h-3.5" />
                </button>

                {/* Favorite button */}
                <button
                  type="button"
                  aria-label="Favorite"
                  onClick={() => void updateMediaItem(item.id, { isFavorite: !item.isFavorite })}
                  className={`absolute top-2.5 right-2.5 z-10 w-7 h-7 rounded-md bg-black/60 backdrop-blur-sm flex items-center justify-center cursor-pointer ${
                    item.isFavorite ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
                  }`}
                >
                  <Heart
                    className={`w-3.5 h-3.5 ${
                      item.isFavorite ? 'text-[#FFD000] fill-[#FFD000]' : 'text-white'
                    }`}
                  />
                </button>

                <button
                  type="button"
                  onClick={() => setPreviewItem(item)}
                  className="block w-full text-left cursor-pointer"
                >
                  <div
                    className={`relative bg-[#0B0B0B] overflow-hidden ${
                      viewMode === 'masonry'
                        ? ''
                        : mode === 'videos' || viewMode === 'large'
                        ? 'aspect-video'
                        : 'aspect-square'
                    }`}
                  >
                    {item.category === 'image' || item.category === 'video' ? (
                      <VaultImage
                        storageKey={item.storageKey}
                        hasThumbnail={item.hasThumbnail}
                        useFull={viewMode === 'large' && item.category === 'image'}
                        alt={item.name}
                        className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                        fallbackIcon={renderCategoryIcon(item.category)}
                      />
                    ) : (
                      <div className="aspect-square flex items-center justify-center">
                        {renderCategoryIcon(item.category)}
                      </div>
                    )}

                    {item.category === 'video' && (
                      <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                        <span className="w-11 h-11 rounded-full bg-black/70 border border-white/25 flex items-center justify-center text-[#FFD000]">
                          <Play className="w-4 h-4 fill-current ml-0.5" />
                        </span>
                      </div>
                    )}

                    {item.durationSec && (
                      <span className="absolute bottom-2 right-2 px-1.5 py-0.5 rounded bg-black/80 text-[10px] font-mono tabular-nums text-white">
                        {formatDuration(item.durationSec)}
                      </span>
                    )}
                  </div>

                  <div className="p-3">
                    <p className="text-xs font-semibold text-white truncate">{item.name}</p>
                    <div className="mt-1 flex items-center justify-between gap-2 text-[11px] text-neutral-400">
                      <span className="font-mono tabular-nums">{formatBytes(item.sizeBytes)}</span>
                      <span className="truncate">
                        {isDup ? 'Duplicate' : item.width && item.height ? `${item.width}×${item.height}` : item.extension?.toUpperCase() || item.category}
                      </span>
                    </div>
                  </div>
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* Fullscreen Preview / Inspector Modal */}
      {previewItem && (
        <div
          className="fixed inset-0 z-[100] bg-black/92 backdrop-blur-xl flex flex-col lg:flex-row"
          role="dialog"
          aria-modal="true"
        >
          {/* Main Media Stage */}
          <div className="flex-1 flex flex-col min-w-0 relative">
            <div className="flex items-center justify-between gap-3 px-5 py-3.5 border-b border-white/10 bg-[#0A0A0A]/80">
              <div className="min-w-0">
                <h2 className="font-display font-bold text-sm sm:text-base text-white truncate">
                  {previewItem.name}
                </h2>
                <p className="text-[11px] text-neutral-400 font-mono">
                  {previewItem.mimeType} · {formatBytes(previewItem.sizeBytes)}
                  {previewItem.width && previewItem.height ? ` · ${previewItem.width}×${previewItem.height}` : ''}
                </p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {previewItem.category === 'image' && (
                  <>
                    <button
                      type="button"
                      onClick={() => setZoom((z) => Math.max(0.5, z - 0.25))}
                      aria-label="Zoom out"
                      className="p-2 rounded-lg border border-white/15 text-neutral-200 hover:border-[#FFD000] cursor-pointer"
                    >
                      <ZoomOut className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setZoom((z) => Math.min(3, z + 0.25))}
                      aria-label="Zoom in"
                      className="p-2 rounded-lg border border-white/15 text-neutral-200 hover:border-[#FFD000] cursor-pointer"
                    >
                      <ZoomIn className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setRotation((r) => (r + 90) % 360)}
                      aria-label="Rotate"
                      className="p-2 rounded-lg border border-white/15 text-neutral-200 hover:border-[#FFD000] cursor-pointer"
                    >
                      <RotateCw className="w-4 h-4" />
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={() => setShareItem(previewItem)}
                  aria-label="Share"
                  className="p-2 rounded-lg border border-white/15 text-neutral-200 hover:border-[#FFD000] cursor-pointer"
                >
                  <Share2 className="w-4 h-4" />
                </button>
                <a
                  href={getFileUrl(previewItem.storageKey, true)}
                  download={previewItem.name}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#FFD000] text-[#080808] text-xs font-bold"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Download</span>
                </a>
                <button
                  type="button"
                  onClick={() => setPreviewItem(null)}
                  aria-label="Close preview"
                  className="p-2 rounded-lg border border-white/15 text-white hover:border-[#FFD000] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 flex items-center justify-center p-4 sm:p-8 overflow-auto">
              {previewItem.category === 'image' ? (
                <div
                  style={{
                    transform: `scale(${zoom}) rotate(${rotation}deg)`,
                    transition: 'transform 180ms cubic-bezier(0.16, 1, 0.3, 1)',
                  }}
                >
                  <VaultImage
                    storageKey={previewItem.storageKey}
                    useFull
                    alt={previewItem.name}
                    className="max-h-[78vh] max-w-full rounded-lg object-contain shadow-2xl"
                  />
                </div>
              ) : previewItem.category === 'video' ? (
                <video
                  src={getFileUrl(previewItem.storageKey)}
                  controls
                  autoPlay
                  className="max-h-[78vh] max-w-full rounded-xl bg-black shadow-2xl"
                  onPause={(e) => {
                    const sec = Math.floor(e.currentTarget.currentTime);
                    if (sec > 1) void updateMediaItem(previewItem.id, { watchProgressSec: sec });
                  }}
                />
              ) : previewItem.category === 'audio' ? (
                <div className="p-10 rounded-2xl border border-[#292929] bg-[#151515] text-center space-y-5 w-full max-w-lg">
                  <FileAudio className="w-12 h-12 text-[#FFD000] mx-auto" />
                  <p className="font-display font-bold text-lg text-white">{previewItem.name}</p>
                  <audio src={getFileUrl(previewItem.storageKey)} controls className="w-full" />
                </div>
              ) : previewItem.mimeType === 'application/pdf' ? (
                <iframe
                  title={previewItem.name}
                  src={getFileUrl(previewItem.storageKey)}
                  className="w-full h-[78vh] rounded-xl border border-[#292929] bg-white"
                />
              ) : (
                <div className="p-10 rounded-2xl border border-[#292929] bg-[#151515] text-center space-y-4 max-w-md">
                  {renderCategoryIcon(previewItem.category)}
                  <h3 className="font-display font-bold text-lg text-white">{previewItem.name}</h3>
                  <p className="text-xs text-neutral-400">
                    Original file preserved safely in your cloud vault. Download to open in your desktop app.
                  </p>
                  <a
                    href={getFileUrl(previewItem.storageKey, true)}
                    download={previewItem.name}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#FFD000] text-[#080808] text-sm font-bold"
                  >
                    <Download className="w-4 h-4" />
                    Download Original
                  </a>
                </div>
              )}
            </div>
          </div>

          {/* Side Metadata Editor */}
          <aside className="w-full lg:w-[320px] border-t lg:border-t-0 lg:border-l border-white/10 bg-[#111111] p-5 overflow-y-auto space-y-4 shrink-0">
            <h3 className="font-display font-bold text-sm text-white">File Details &amp; Metadata</h3>

            <div>
              <label className="block text-[11px] text-neutral-400 mb-1">Display Name</label>
              <input
                type="text"
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                className="w-full rounded-lg bg-[#080808] border border-[#292929] px-3 py-2 text-xs text-white focus:outline-none focus:border-[#FFD000]"
              />
            </div>

            <div>
              <label className="block text-[11px] text-neutral-400 mb-1">Folder</label>
              <select
                value={editFolder}
                onChange={(e) => setEditFolder(e.target.value)}
                className="w-full rounded-lg bg-[#080808] border border-[#292929] px-3 py-2 text-xs text-white focus:outline-none focus:border-[#FFD000]"
              >
                <option value="">Root (Unfiled)</option>
                {activeFolders.map((f) => (
                  <option key={f.id} value={f.id}>{f.name}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] text-neutral-400 mb-1 inline-flex items-center gap-1">
                <Tag className="w-3 h-3 text-[#FFD000]" />
                Tags (comma separated)
              </label>
              <input
                type="text"
                value={editTags}
                onChange={(e) => setEditTags(e.target.value)}
                placeholder="campaign, logo, 4k"
                className="w-full rounded-lg bg-[#080808] border border-[#292929] px-3 py-2 text-xs text-white focus:outline-none focus:border-[#FFD000]"
              />
            </div>

            <div>
              <label className="block text-[11px] text-neutral-400 mb-1">Description</label>
              <textarea
                rows={3}
                value={editDesc}
                onChange={(e) => setEditDesc(e.target.value)}
                className="w-full rounded-lg bg-[#080808] border border-[#292929] px-3 py-2 text-xs text-white focus:outline-none focus:border-[#FFD000] resize-none"
              />
            </div>

            <button
              type="button"
              onClick={handleSaveDetails}
              className="w-full py-2.5 rounded-lg bg-[#FFD000] text-[#080808] text-xs font-bold hover:bg-[#FFDC40] cursor-pointer"
            >
              Save Changes
            </button>

            <div className="pt-4 border-t border-[#242424] space-y-2 text-[11px] text-neutral-400 font-mono">
              <div className="flex justify-between">
                <span>Source</span>
                <span className="text-neutral-200">{previewItem.source}</span>
              </div>
              <div className="flex justify-between">
                <span>Uploaded</span>
                <span className="text-neutral-200">{formatTimestamp(previewItem.createdAt)}</span>
              </div>
              {previewItem.sha256 && (
                <div>
                  <span className="block mb-0.5">SHA-256</span>
                  <span className="block text-[10px] text-neutral-300 break-all bg-[#080808] p-2 rounded border border-[#222]">
                    {previewItem.sha256}
                  </span>
                </div>
              )}
              {previewItem.aiPrompt && (
                <div>
                  <span className="block mb-0.5 text-[#FFD000]">AI Prompt</span>
                  <p className="text-[11px] font-body text-neutral-300 bg-[#080808] p-2 rounded border border-[#222]">
                    {previewItem.aiPrompt}
                  </p>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => {
                const target = previewItem;
                setPreviewItem(null);
                setTrashConfirmItem(target);
              }}
              className="w-full py-2 rounded-lg border border-red-500/40 bg-red-500/10 text-red-300 text-xs font-semibold hover:bg-red-500/20 inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Move to Trash
            </button>
          </aside>
        </div>
      )}

      <ShareModal item={shareItem} onClose={() => setShareItem(null)} />

      <ConfirmModal
        open={Boolean(trashConfirmItem)}
        title="Move file to Trash?"
        message={`"${trashConfirmItem?.name}" will be moved to Trash and can be restored before permanent deletion.`}
        confirmLabel="Move to Trash"
        danger
        onCancel={() => setTrashConfirmItem(null)}
        onConfirm={async () => {
          if (trashConfirmItem) await trashMediaItem(trashConfirmItem);
          setTrashConfirmItem(null);
        }}
      />
    </div>
  );
}
