import { useEffect, useState } from 'react';
import {
  ArrowUpRight,
  MessageCircle,
  Pause,
  Play,
  RotateCcw,
  X,
} from 'lucide-react';
import {
  PORTFOLIO_CATEGORIES,
  PORTFOLIO_ITEMS,
  PortfolioCategory,
  PortfolioItem,
  buildWhatsAppUrl,
} from '../data/agencyData';

interface PortfolioSectionProps {
  onRequestSimilar: (serviceTitle: string) => void;
}

function parseDurationToSeconds(duration?: string): number {
  if (!duration) return 15;
  const parts = duration.split(':').map((n) => Number(n));
  if (parts.length === 2 && !Number.isNaN(parts[0]) && !Number.isNaN(parts[1])) {
    return parts[0] * 60 + parts[1];
  }
  return 15;
}

function formatSeconds(sec: number): string {
  const clamped = Math.max(0, Math.floor(sec));
  const m = Math.floor(clamped / 60);
  const s = clamped % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

function TypographicPosterArtwork({ compact = false }: { compact?: boolean }) {
  return (
    <div className="relative w-full h-full min-h-[320px] bg-[#0B0B0B] flex flex-col justify-between p-6 sm:p-8 overflow-hidden select-none">
      {/* Crisp geometric diagonal neon accent */}
      <div
        aria-hidden="true"
        className="absolute -right-12 -top-12 w-52 h-52 rounded-full border-[18px] border-[#EFFE00]/90"
      />
      <div
        aria-hidden="true"
        className="absolute left-0 bottom-0 w-full h-1/2 bg-[linear-gradient(135deg,rgba(239,254,0,0.08)_0%,transparent_55%)]"
      />
      <div className="relative z-10 flex items-center justify-between text-[11px] font-mono tracking-[0.2em] text-neutral-400">
        <span>VEXORA</span>
        <span>04:05</span>
      </div>
      <div className="relative z-10 my-auto py-6">
        <p
          className={`font-display font-black leading-[0.92] tracking-[-0.04em] text-white ${
            compact ? 'text-4xl sm:text-5xl' : 'text-5xl sm:text-7xl'
          }`}
        >
          BOLD
          <br />
          <span className="text-[#EFFE00]">IDEAS</span>
          <br />
          FIRST.
        </p>
      </div>
      <div className="relative z-10 pt-4 border-t border-white/15 flex items-center justify-between text-xs text-neutral-300">
        <span>Identity Study</span>
        <span className="text-[#EFFE00] font-medium">Concept Poster</span>
      </div>
    </div>
  );
}

export function PortfolioSection({ onRequestSimilar }: PortfolioSectionProps) {
  const [activeCategory, setActiveCategory] = useState<PortfolioCategory>('All');
  const [activeItem, setActiveItem] = useState<PortfolioItem | null>(null);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const [isPlaying, setIsPlaying] = useState(true);
  const [progress, setProgress] = useState(0);

  const filteredItems =
    activeCategory === 'All'
      ? PORTFOLIO_ITEMS
      : PORTFOLIO_ITEMS.filter((item) => item.category === activeCategory);

  // Close lightbox with Escape key & lock body scroll while open
  useEffect(() => {
    if (!activeItem) return;
    setIsPlaying(activeItem.isVideo);
    setProgress(0);

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setActiveItem(null);
      if (e.key === ' ' && activeItem.isVideo) {
        e.preventDefault();
        setIsPlaying((p) => !p);
      }
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [activeItem]);

  // Smooth preview playback timer for video/reel lightbox
  useEffect(() => {
    if (!activeItem || !activeItem.isVideo || !isPlaying) return;
    const totalSec = parseDurationToSeconds(activeItem.duration);
    const interval = window.setInterval(() => {
      setProgress((prev) => {
        const next = prev + 0.1 / totalSec;
        return next >= 1 ? 0 : next;
      });
    }, 100);
    return () => window.clearInterval(interval);
  }, [activeItem, isPlaying]);

  const totalDuration = parseDurationToSeconds(activeItem?.duration);
  const currentSeconds = progress * totalDuration;

  return (
    <section id="portfolio" className="relative py-20 sm:py-28 px-5 sm:px-8 bg-[#050505]">
      <div className="max-w-7xl mx-auto">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-8 mb-10 sm:mb-12">
          <div>
            <p className="text-xs sm:text-sm font-medium text-[#EFFE00] mb-3 tracking-wide">
              Our Portfolio
            </p>
            <h2 className="font-display font-bold text-3xl sm:text-4xl lg:text-[2.75rem] tracking-tight text-white text-balance">
              Creative directions &amp; studio showreel.
            </h2>
            <p className="mt-3 text-sm sm:text-base text-neutral-400 max-w-xl leading-relaxed">
              Explore studio showcase concepts across AI videos, advertisements, reels, and posters.
              Select any piece to inspect the preview or request a similar style for your brand.
            </p>
          </div>

          {/* Interactive category filter controls */}
          <div
            role="tablist"
            aria-label="Filter portfolio by category"
            className="flex flex-wrap items-center gap-1.5 p-1.5 rounded-xl bg-[#0F0F0F] border border-white/10 w-fit"
          >
            {PORTFOLIO_CATEGORIES.map((category) => {
              const active = activeCategory === category;
              return (
                <button
                  key={category}
                  role="tab"
                  type="button"
                  aria-selected={active}
                  onClick={() => setActiveCategory(category)}
                  className={`px-3.5 sm:px-4 py-2 rounded-lg text-xs sm:text-sm font-medium whitespace-nowrap shrink-0 transition-all duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#EFFE00] ${
                    active
                      ? 'bg-[#EFFE00] text-[#050505] font-bold'
                      : 'text-neutral-300 hover:text-white hover:bg-white/5'
                  }`}
                >
                  {category}
                </button>
              );
            })}
          </div>
        </div>

        {/* Media-first asymmetric portfolio grid */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5 auto-rows-fr">
          {filteredItems.map((item) => {
            const imgFailed = item.image ? failedImages[item.id] : true;

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveItem(item)}
                className={`${
                  activeCategory === 'All' ? item.spanClass : 'md:col-span-1'
                } group relative text-left rounded-2xl overflow-hidden border border-white/10 bg-[#0D0D0D] hover:border-[#EFFE00]/55 transition-all duration-200 flex flex-col cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#EFFE00]`}
              >
                <div
                  className={`relative w-full overflow-hidden flex-1 ${
                    activeCategory === 'All' ? item.aspectClass : 'aspect-[4/3]'
                  } bg-[#0B0B0B]`}
                >
                  {item.isTypographicArtwork ? (
                    <TypographicPosterArtwork compact />
                  ) : !imgFailed && item.image ? (
                    <img
                      src={item.image}
                      alt={item.title}
                      referrerPolicy="no-referrer"
                      onError={() =>
                        setFailedImages((prev) => ({ ...prev, [item.id]: true }))
                      }
                      className="w-full h-full object-cover object-center transition-transform duration-500 ease-out group-hover:scale-105"
                    />
                  ) : (
                    <div className="w-full h-full min-h-[260px] flex flex-col items-center justify-center p-6 bg-[radial-gradient(circle_at_center,rgba(239,254,0,0.16),rgba(10,10,10,1)_70%)] text-center">
                      <span className="font-display font-bold text-lg text-white">
                        {item.title}
                      </span>
                      <span className="mt-1 text-xs text-neutral-400">{item.format}</span>
                    </div>
                  )}

                  {/* Measured contrast scrim */}
                  {!item.isTypographicArtwork && (
                    <div
                      aria-hidden="true"
                      className="absolute inset-0 bg-gradient-to-t from-[#050505]/92 via-[#050505]/25 to-transparent"
                    />
                  )}

                  {/* Play button indicator on video/reel previews */}
                  {item.isVideo && (
                    <div
                      aria-hidden="true"
                      className="absolute inset-0 flex items-center justify-center"
                    >
                      <span className="w-14 h-14 sm:w-16 sm:h-16 rounded-full bg-[#050505]/70 backdrop-blur-md border border-white/25 flex items-center justify-center text-white group-hover:bg-[#EFFE00] group-hover:border-[#EFFE00] group-hover:text-[#050505] group-hover:scale-105 transition-all duration-200 shadow-xl">
                        <Play className="w-5 h-5 sm:w-6 sm:h-6 fill-current ml-0.5" />
                      </span>
                    </div>
                  )}

                  {/* Bottom unboxed title & metadata */}
                  {!item.isTypographicArtwork && (
                    <div className="absolute bottom-0 left-0 right-0 p-5 sm:p-6">
                      <div className="flex items-center gap-2 text-xs text-neutral-300 mb-1.5">
                        <span className="text-[#EFFE00] font-medium">{item.category}</span>
                        <span aria-hidden="true" className="text-neutral-500">
                          ·
                        </span>
                        <span className="font-mono tabular-nums">
                          {item.duration ?? item.format}
                        </span>
                      </div>
                      <h3 className="font-display font-bold text-lg sm:text-xl text-white leading-snug group-hover:text-[#EFFE00] transition-colors">
                        {item.title}
                      </h3>
                    </div>
                  )}
                </div>
              </button>
            );
          })}
        </div>

        {/* Lightbox / Interactive Video Preview Modal */}
        {activeItem && (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="portfolio-modal-title"
            className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-black/90 backdrop-blur-xl"
            onClick={() => setActiveItem(null)}
          >
            <div
              className="relative w-full max-w-4xl rounded-2xl border border-white/15 bg-[#0A0A0A] overflow-hidden shadow-2xl max-h-[92vh] overflow-y-auto"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Modal top bar */}
              <div className="flex items-center justify-between gap-4 px-5 sm:px-6 py-4 border-b border-white/10">
                <div className="flex items-center gap-2 text-xs sm:text-sm text-neutral-300 min-w-0">
                  <span className="text-[#EFFE00] font-medium whitespace-nowrap">
                    {activeItem.category}
                  </span>
                  <span aria-hidden="true" className="text-neutral-600">
                    ·
                  </span>
                  <span className="truncate font-mono tabular-nums">{activeItem.format}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveItem(null)}
                  aria-label="Close preview modal"
                  className="inline-flex items-center justify-center w-9 h-9 rounded-lg border border-white/15 text-neutral-200 hover:border-[#EFFE00] hover:text-[#EFFE00] transition-colors shrink-0 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Media stage */}
              <div className="relative aspect-video bg-[#050505] overflow-hidden flex items-center justify-center">
                {activeItem.isTypographicArtwork ? (
                  <TypographicPosterArtwork />
                ) : activeItem.image && !failedImages[activeItem.id] ? (
                  <img
                    src={activeItem.image}
                    alt={activeItem.title}
                    referrerPolicy="no-referrer"
                    className={`w-full h-full object-contain bg-[#050505] ${
                      activeItem.isVideo && isPlaying ? 'animate-vexora-kenburns' : ''
                    }`}
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-neutral-400 text-sm">
                    Preview unavailable
                  </div>
                )}

                {/* Video preview overlay controls */}
                {activeItem.isVideo && (
                  <div className="absolute bottom-0 left-0 right-0 p-4 sm:p-5 bg-gradient-to-t from-black/95 via-black/65 to-transparent">
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => setIsPlaying((prev) => !prev)}
                        aria-label={isPlaying ? 'Pause preview' : 'Play preview'}
                        className="w-9 h-9 rounded-full bg-[#EFFE00] text-[#050505] flex items-center justify-center shrink-0 hover:bg-white transition-colors cursor-pointer"
                      >
                        {isPlaying ? (
                          <Pause className="w-4 h-4 fill-current" />
                        ) : (
                          <Play className="w-4 h-4 fill-current ml-0.5" />
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setProgress(0);
                          setIsPlaying(true);
                        }}
                        aria-label="Restart preview"
                        className="w-8 h-8 rounded-full bg-white/10 text-white flex items-center justify-center shrink-0 hover:bg-white/20 transition-colors cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                      </button>

                      {/* Scrubbable progress timeline */}
                      <input
                        type="range"
                        min={0}
                        max={1000}
                        value={Math.round(progress * 1000)}
                        onChange={(e) => setProgress(Number(e.target.value) / 1000)}
                        aria-label="Preview timeline"
                        className="flex-1 h-1.5 accent-[#EFFE00] cursor-pointer bg-white/20 rounded-full"
                      />

                      <span className="font-mono tabular-nums text-xs text-neutral-200 whitespace-nowrap shrink-0">
                        {formatSeconds(currentSeconds)} / {formatSeconds(totalDuration)}
                      </span>
                    </div>
                  </div>
                )}
              </div>

              {/* Project details & CTAs */}
              <div className="p-6 sm:p-8 flex flex-col md:flex-row md:items-end justify-between gap-6">
                <div className="max-w-xl">
                  <h3
                    id="portfolio-modal-title"
                    className="font-display font-bold text-2xl text-white"
                  >
                    {activeItem.title}
                  </h3>
                  <p className="mt-2.5 text-sm sm:text-base text-neutral-300 leading-relaxed">
                    {activeItem.summary}
                  </p>
                  <p className="mt-3 text-xs text-neutral-500">{activeItem.directionNotes}</p>
                </div>

                <div className="flex flex-col sm:flex-row gap-3 shrink-0">
                  <a
                    href={buildWhatsAppUrl(
                      `Hi VEXORA! I saw "${activeItem.title}" (${activeItem.category}) on your website and would like something similar for my brand.`
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-lg bg-[#EFFE00] text-[#050505] text-sm font-bold hover:bg-white transition-colors whitespace-nowrap"
                  >
                    <MessageCircle className="w-4 h-4" aria-hidden="true" />
                    <span>WhatsApp Enquiry</span>
                  </a>

                  <button
                    type="button"
                    onClick={() => {
                      const match = activeItem.serviceMatch;
                      setActiveItem(null);
                      onRequestSimilar(match);
                    }}
                    className="inline-flex items-center justify-center gap-1.5 px-5 py-3 rounded-lg border border-white/15 bg-white/5 text-white text-sm font-semibold hover:border-[#EFFE00]/60 hover:text-[#EFFE00] transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <span>Book Similar</span>
                    <ArrowUpRight className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
