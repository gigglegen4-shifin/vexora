import { useMemo, useState } from 'react';
import { BookOpen, Check, Copy, Heart, Plus, Search, Trash2 } from 'lucide-react';
import { useVexora } from '../../context/VexoraContext';
import { PROMPT_CATEGORIES } from '../../types/vexora';
import { EmptyState } from '../ui/VexoraBrand';

export function PromptLibraryPage() {
  const { prompts, createPrompt, updatePrompt, deletePrompt, toast } = useVexora();
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [creating, setCreating] = useState(false);
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [category, setCategory] = useState<string>(PROMPT_CATEGORIES[0]);
  const [tags, setTags] = useState('');
  const [copiedId, setCopiedId] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return prompts.filter((p) => {
      if (categoryFilter === 'Favorites' && !p.isFavorite) return false;
      if (categoryFilter !== 'All' && categoryFilter !== 'Favorites' && p.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        p.title.toLowerCase().includes(q) ||
        p.content.toLowerCase().includes(q) ||
        (p.tags || []).some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [prompts, search, categoryFilter]);

  const handleSave = async () => {
    if (!title.trim() || !content.trim()) return;
    await createPrompt({
      title: title.trim(),
      content: content.trim(),
      category,
      tags: tags
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean)
        .slice(0, 20),
      isFavorite: false,
    });
    setTitle('');
    setContent('');
    setTags('');
    setCreating(false);
  };

  const handleCopy = async (id: string, text: string, currentCount: number) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      void updatePrompt(id, { usageCount: currentCount + 1 });
      toast('Prompt copied to clipboard', 'success');
      window.setTimeout(() => setCopiedId(''), 1800);
    } catch {
      toast('Clipboard unavailable', 'warning');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display font-extrabold text-2xl sm:text-3xl text-white">Prompt Library</h1>
          <p className="text-sm text-neutral-400 mt-1">
            Store, categorize, favorite, and reuse your best AI image, video, marketing, and character prompts.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setCreating((v) => !v)}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#FFD000] text-[#080808] text-sm font-bold hover:bg-[#FFDC40] cursor-pointer shrink-0"
        >
          <Plus className="w-4 h-4" />
          New Prompt
        </button>
      </div>

      {creating && (
        <div className="rounded-2xl border border-[#FFD000]/40 bg-[#151515] p-6 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Prompt title"
              className="rounded-lg bg-[#0D0D0D] border border-[#292929] px-3 py-2.5 text-sm text-white focus:outline-none focus:border-[#FFD000]"
            />
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="rounded-lg bg-[#0D0D0D] border border-[#292929] px-3 py-2.5 text-sm text-white"
            >
              {PROMPT_CATEGORIES.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>
          <textarea
            rows={4}
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder="Write the full reusable prompt template…"
            className="w-full rounded-xl bg-[#0D0D0D] border border-[#292929] p-3 text-sm text-white focus:outline-none focus:border-[#FFD000]"
          />
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <input
              type="text"
              value={tags}
              onChange={(e) => setTags(e.target.value)}
              placeholder="Tags (comma separated, e.g. neon, product, 4k)"
              className="flex-1 rounded-lg bg-[#0D0D0D] border border-[#292929] px-3 py-2 text-xs text-white focus:outline-none focus:border-[#FFD000]"
            />
            <div className="flex items-center gap-2">
              <button type="button" onClick={() => setCreating(false)} className="px-4 py-2 rounded-lg border border-[#292929] text-xs text-neutral-300 cursor-pointer">
                Cancel
              </button>
              <button type="button" onClick={handleSave} className="px-4 py-2 rounded-lg bg-[#FFD000] text-[#080808] text-xs font-bold cursor-pointer">
                Save Prompt
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Search & Category filters */}
      <div className="flex flex-col md:flex-row gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="w-4 h-4 text-neutral-500 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search prompts or tags…"
            className="w-full h-10 pl-9 pr-3 rounded-xl bg-[#151515] border border-[#292929] text-sm text-white focus:outline-none focus:border-[#FFD000]"
          />
        </div>
        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="h-10 rounded-xl bg-[#151515] border border-[#292929] px-3 text-sm text-white"
        >
          <option value="All">All Categories</option>
          <option value="Favorites">Favorites Only</option>
          {PROMPT_CATEGORIES.map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
        </select>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<BookOpen className="w-6 h-6" />}
          title="No prompts saved yet"
          description="Save your favorite AI prompts or generate enhanced templates in AI Studio."
          actionLabel="Create Prompt"
          onAction={() => setCreating(true)}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((p) => (
            <article key={p.id} className="rounded-2xl border border-[#292929] bg-[#151515] p-5 flex flex-col justify-between vx-card-hover">
              <div>
                <div className="flex items-start justify-between gap-2 mb-2">
                  <span className="text-[11px] font-medium text-[#FFD000]">{p.category}</span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => void updatePrompt(p.id, { isFavorite: !p.isFavorite })}
                      aria-label="Toggle favorite"
                      className="p-1 cursor-pointer"
                    >
                      <Heart className={`w-3.5 h-3.5 ${p.isFavorite ? 'text-[#FFD000] fill-[#FFD000]' : 'text-neutral-500'}`} />
                    </button>
                    <button
                      type="button"
                      onClick={() => void deletePrompt(p.id)}
                      aria-label="Delete prompt"
                      className="p-1 text-neutral-500 hover:text-red-400 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
                <h3 className="font-display font-bold text-base text-white mb-2">{p.title}</h3>
                <p className="text-xs text-neutral-300 leading-relaxed line-clamp-4 whitespace-pre-wrap">
                  {p.content}
                </p>
                {(p.tags || []).length > 0 && (
                  <p className="mt-3 text-[11px] text-neutral-500">
                    {p.tags.join(' · ')}
                  </p>
                )}
              </div>

              <div className="mt-4 pt-3 border-t border-[#242424] flex items-center justify-between">
                <span className="text-[11px] font-mono text-neutral-500">Copied {p.usageCount || 0}×</span>
                <button
                  type="button"
                  onClick={() => void handleCopy(p.id, p.content, p.usageCount || 0)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#FFD000] text-[#080808] text-xs font-bold cursor-pointer"
                >
                  {copiedId === p.id ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedId === p.id ? 'Copied' : 'Copy'}
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
