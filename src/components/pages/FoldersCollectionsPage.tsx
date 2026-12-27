import { useMemo, useState } from 'react';
import {
  ChevronRight,
  Folder as FolderIcon,
  FolderPlus,
  Heart,
  Layers,
  Lock,
  Plus,
  Trash2,
  Users,
} from 'lucide-react';
import { useVexora } from '../../context/VexoraContext';
import { formatBytes } from '../../types/vexora';
import { ConfirmModal, EmptyState, VaultImage } from '../ui/VexoraBrand';

const FOLDER_COLORS = ['#FFD000', '#FFFFFF', '#F59E0B', '#38BDF8', '#A78BFA', '#34D399', '#FB7185'];

export function FoldersPage() {
  const {
    folders,
    mediaItems,
    createFolder,
    updateFolder,
    deleteFolderPermanently,
    setRoute,
  } = useVexora();

  const [currentParentId, setCurrentParentId] = useState('');
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');
  const [desc, setDesc] = useState('');
  const [color, setColor] = useState(FOLDER_COLORS[0]);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const activeFolders = useMemo(() => folders.filter((f) => !f.isTrashed), [folders]);

  const childFolders = useMemo(
    () => activeFolders.filter((f) => (f.parentId || '') === currentParentId),
    [activeFolders, currentParentId]
  );

  const filesInCurrent = useMemo(
    () => mediaItems.filter((m) => !m.isTrashed && (m.folderId || '') === currentParentId),
    [mediaItems, currentParentId]
  );

  const breadcrumbs = useMemo(() => {
    const chain: Array<{ id: string; name: string }> = [];
    let cursor = currentParentId;
    const guard = new Set<string>();
    while (cursor && !guard.has(cursor)) {
      guard.add(cursor);
      const found = activeFolders.find((f) => f.id === cursor);
      if (!found) break;
      chain.unshift({ id: found.id, name: found.name });
      cursor = found.parentId || '';
    }
    return chain;
  }, [activeFolders, currentParentId]);

  const handleCreate = async () => {
    if (!name.trim()) return;
    await createFolder(name.trim(), currentParentId, color, 'folder', desc.trim());
    setName('');
    setDesc('');
    setCreating(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display font-extrabold text-2xl sm:text-3xl text-white">Folder Manager</h1>
          <p className="text-sm text-neutral-400 mt-1">
            Organize projects with nested subfolders, custom colors, and live storage rollups.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setCreating((v) => !v)}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#FFD000] text-[#080808] text-sm font-bold hover:bg-[#FFDC40] cursor-pointer shrink-0"
        >
          <FolderPlus className="w-4 h-4" />
          New Folder
        </button>
      </div>

      {/* Breadcrumbs */}
      <nav className="flex flex-wrap items-center gap-1.5 text-xs text-neutral-400">
        <button
          type="button"
          onClick={() => setCurrentParentId('')}
          className={`hover:text-[#FFD000] cursor-pointer ${!currentParentId ? 'text-[#FFD000] font-bold' : ''}`}
        >
          Root Vault
        </button>
        {breadcrumbs.map((crumb) => (
          <span key={crumb.id} className="inline-flex items-center gap-1.5">
            <ChevronRight className="w-3.5 h-3.5 text-neutral-600" />
            <button
              type="button"
              onClick={() => setCurrentParentId(crumb.id)}
              className="hover:text-[#FFD000] cursor-pointer text-white font-medium"
            >
              {crumb.name}
            </button>
          </span>
        ))}
      </nav>

      {/* Create Form */}
      {creating && (
        <div className="rounded-2xl border border-[#FFD000]/40 bg-[#151515] p-5 space-y-4">
          <h2 className="font-display font-bold text-base text-white">Create New Folder</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Folder name (e.g. Client Campaigns)"
              className="rounded-lg bg-[#0D0D0D] border border-[#292929] px-3 py-2.5 text-sm text-white focus:outline-none focus:border-[#FFD000]"
            />
            <input
              type="text"
              value={desc}
              onChange={(e) => setDesc(e.target.value)}
              placeholder="Short description (optional)"
              className="rounded-lg bg-[#0D0D0D] border border-[#292929] px-3 py-2.5 text-sm text-white focus:outline-none focus:border-[#FFD000]"
            />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-2">
              <span className="text-xs text-neutral-400">Accent Color:</span>
              {FOLDER_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setColor(c)}
                  aria-label={`Select color ${c}`}
                  className={`w-6 h-6 rounded-full cursor-pointer border-2 ${color === c ? 'border-white scale-110' : 'border-transparent'}`}
                  style={{ backgroundColor: c }}
                />
              ))}
            </div>
            <div className="flex items-center gap-2">
              <button type="button" onClick={() => setCreating(false)} className="px-4 py-2 rounded-lg border border-[#292929] text-xs text-neutral-300 cursor-pointer">
                Cancel
              </button>
              <button type="button" onClick={handleCreate} className="px-4 py-2 rounded-lg bg-[#FFD000] text-[#080808] text-xs font-bold cursor-pointer">
                Create Folder
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Subfolders Grid */}
      {childFolders.length === 0 ? (
        <EmptyState
          icon={<FolderIcon className="w-6 h-6" />}
          title="No subfolders here yet"
          description="Create nested folders to keep client assets, reels, raw videos, and brand kits cleanly structured."
          actionLabel="Create Folder"
          onAction={() => setCreating(true)}
        />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {childFolders.map((folder) => {
            const folderFiles = mediaItems.filter((m) => !m.isTrashed && m.folderId === folder.id);
            const size = folderFiles.reduce((s, m) => s + m.sizeBytes, 0);
            return (
              <div key={folder.id} className="rounded-2xl border border-[#292929] bg-[#151515] p-5 vx-card-hover flex flex-col justify-between">
                <div>
                  <div className="flex items-start justify-between gap-2 mb-4">
                    <button
                      type="button"
                      onClick={() => setCurrentParentId(folder.id)}
                      className="w-11 h-11 rounded-xl flex items-center justify-center cursor-pointer"
                      style={{ backgroundColor: `${folder.color}20`, color: folder.color }}
                    >
                      <FolderIcon className="w-5 h-5" />
                    </button>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => void updateFolder(folder.id, { isFavorite: !folder.isFavorite })}
                        aria-label="Favorite folder"
                        className="p-1.5 rounded-md hover:bg-[#242424] cursor-pointer"
                      >
                        <Heart className={`w-3.5 h-3.5 ${folder.isFavorite ? 'text-[#FFD000] fill-[#FFD000]' : 'text-neutral-500'}`} />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeletingId(folder.id)}
                        aria-label="Delete folder"
                        className="p-1.5 rounded-md hover:bg-red-500/20 text-neutral-500 hover:text-red-400 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  <button type="button" onClick={() => setCurrentParentId(folder.id)} className="text-left w-full cursor-pointer">
                    <h3 className="font-display font-bold text-base text-white truncate">{folder.name}</h3>
                    {folder.description && (
                      <p className="text-xs text-neutral-400 line-clamp-2 mt-1">{folder.description}</p>
                    )}
                  </button>
                </div>
                <div className="mt-4 pt-3 border-t border-[#242424] flex items-center justify-between text-[11px] font-mono text-neutral-400">
                  <span>{folderFiles.length} items</span>
                  <span>{formatBytes(size)}</span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Files inside current folder */}
      {filesInCurrent.length > 0 && (
        <div className="pt-4">
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-display font-bold text-base text-white">
              Files in {currentParentId ? breadcrumbs[breadcrumbs.length - 1]?.name : 'Root'} ({filesInCurrent.length})
            </h2>
            <button type="button" onClick={() => setRoute('files')} className="text-xs text-[#FFD000] hover:underline cursor-pointer">
              Manage in All Files
            </button>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3">
            {filesInCurrent.slice(0, 12).map((item) => (
              <div key={item.id} className="rounded-xl border border-[#292929] bg-[#151515] overflow-hidden">
                <div className="aspect-square bg-[#0C0C0C]">
                  {item.category === 'image' || item.category === 'video' ? (
                    <VaultImage storageKey={item.storageKey} hasThumbnail={item.hasThumbnail} alt={item.name} className="w-full h-full object-cover" />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-xs font-mono text-[#FFD000]">
                      {(item.extension || item.category).toUpperCase()}
                    </div>
                  )}
                </div>
                <p className="p-2 text-[11px] text-white truncate">{item.name}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deletingId)}
        title="Delete folder?"
        message="This removes the folder record. Files inside remain safely stored in Root Vault."
        confirmLabel="Delete Folder"
        danger
        onCancel={() => setDeletingId(null)}
        onConfirm={async () => {
          if (deletingId) await deleteFolderPermanently(deletingId);
          setDeletingId(null);
        }}
      />
    </div>
  );
}

export function CollectionsPage() {
  const { collections, mediaItems, createCollection, updateCollection, deleteCollectionPermanently } = useVexora();
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');
  const [desc, setDesc] = useState('');
  const [visibility, setVisibility] = useState<'private' | 'shared'>('private');
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const activeCollections = useMemo(() => collections.filter((c) => !c.isTrashed), [collections]);

  const handleCreate = async () => {
    if (!name.trim()) return;
    await createCollection(name.trim(), desc.trim(), visibility);
    setName('');
    setDesc('');
    setCreating(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display font-extrabold text-2xl sm:text-3xl text-white">Collections</h1>
          <p className="text-sm text-neutral-400 mt-1">
            Curate moodboards, campaign packs, and mixed collections of images, videos, files, and prompts.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setCreating((v) => !v)}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#FFD000] text-[#080808] text-sm font-bold hover:bg-[#FFDC40] cursor-pointer shrink-0"
        >
          <Plus className="w-4 h-4" />
          New Collection
        </button>
      </div>

      {creating && (
        <div className="rounded-2xl border border-[#FFD000]/40 bg-[#151515] p-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Collection title"
              className="rounded-lg bg-[#0D0D0D] border border-[#292929] px-3 py-2.5 text-sm text-white focus:outline-none focus:border-[#FFD000]"
            />
            <select
              value={visibility}
              onChange={(e) => setVisibility(e.target.value as 'private' | 'shared')}
              className="rounded-lg bg-[#0D0D0D] border border-[#292929] px-3 py-2.5 text-sm text-white focus:outline-none focus:border-[#FFD000]"
            >
              <option value="private">Private Collection</option>
              <option value="shared">Shared Collection</option>
            </select>
          </div>
          <textarea
            rows={2}
            value={desc}
            onChange={(e) => setDesc(e.target.value)}
            placeholder="Collection description…"
            className="w-full rounded-lg bg-[#0D0D0D] border border-[#292929] px-3 py-2 text-sm text-white focus:outline-none focus:border-[#FFD000] resize-none"
          />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setCreating(false)} className="px-4 py-2 rounded-lg border border-[#292929] text-xs text-neutral-300 cursor-pointer">
              Cancel
            </button>
            <button type="button" onClick={handleCreate} className="px-4 py-2 rounded-lg bg-[#FFD000] text-[#080808] text-xs font-bold cursor-pointer">
              Create Collection
            </button>
          </div>
        </div>
      )}

      {activeCollections.length === 0 ? (
        <EmptyState
          icon={<Layers className="w-6 h-6" />}
          title="No collections created yet"
          description="Group related assets across folders using bulk actions in your Image, Video, or File library."
          actionLabel="Create First Collection"
          onAction={() => setCreating(true)}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {activeCollections.map((col) => {
            const firstItem = mediaItems.find((m) => (col.itemIds || []).includes(m.id));
            return (
              <div key={col.id} className="rounded-2xl border border-[#292929] bg-[#151515] overflow-hidden vx-card-hover flex flex-col">
                <div className="aspect-video bg-[#0B0B0B] relative">
                  {firstItem && (firstItem.category === 'image' || firstItem.category === 'video') ? (
                    <VaultImage storageKey={firstItem.storageKey} hasThumbnail={firstItem.hasThumbnail} alt={col.name} className="w-full h-full object-cover" />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-[#FFD000]/60">
                      <Layers className="w-10 h-10" />
                    </div>
                  )}
                  <span className="absolute top-3 left-3 px-2 py-1 rounded-md bg-black/75 text-[10px] font-medium text-neutral-200 inline-flex items-center gap-1">
                    {col.visibility === 'private' ? <Lock className="w-3 h-3" /> : <Users className="w-3 h-3 text-[#FFD000]" />}
                    {col.visibility}
                  </span>
                </div>
                <div className="p-5 flex-1 flex flex-col justify-between">
                  <div>
                    <h3 className="font-display font-bold text-lg text-white">{col.name}</h3>
                    {col.description && <p className="text-xs text-neutral-400 mt-1 line-clamp-2">{col.description}</p>}
                  </div>
                  <div className="mt-4 pt-3 border-t border-[#242424] flex items-center justify-between">
                    <span className="text-xs font-mono text-neutral-400">
                      {col.itemIds?.length || 0} items · {col.promptIds?.length || 0} prompts
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          void updateCollection(col.id, {
                            visibility: col.visibility === 'private' ? 'shared' : 'private',
                          })
                        }
                        className="text-xs text-[#FFD000] hover:underline cursor-pointer"
                      >
                        Toggle
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeletingId(col.id)}
                        aria-label="Delete collection"
                        className="p-1 text-neutral-500 hover:text-red-400 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <ConfirmModal
        open={Boolean(deletingId)}
        title="Delete collection?"
        message="Deleting this collection will not delete the underlying files in your cloud vault."
        confirmLabel="Delete"
        danger
        onCancel={() => setDeletingId(null)}
        onConfirm={async () => {
          if (deletingId) await deleteCollectionPermanently(deletingId);
          setDeletingId(null);
        }}
      />
    </div>
  );
}
