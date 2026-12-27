import { useState } from 'react';
import { ArrowUpRight, Check, Copy, Instagram } from 'lucide-react';
import { BRAND } from '../data/agencyData';
import { VexoraLogo } from './VexoraLogo';

export function InstagramSection() {
  const [copied, setCopied] = useState(false);

  const handleCopyHandle = async () => {
    try {
      await navigator.clipboard.writeText(BRAND.instagramHandle);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      // Fallback: ignore if clipboard API unavailable
    }
  };

  return (
    <section id="instagram" className="relative py-20 sm:py-28 px-5 sm:px-8 bg-[#050505]">
      <div className="max-w-7xl mx-auto">
        <div className="rounded-3xl border border-white/10 bg-[#0B0B0B] overflow-hidden">
          <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
            {/* Official Profile Identity Column */}
            <div className="lg:col-span-7 p-8 sm:p-12 lg:p-14 flex flex-col justify-center">
              <div className="flex items-center gap-3 mb-6">
                <Instagram className="w-5 h-5 text-[#EFFE00]" aria-hidden="true" />
                <span className="text-xs sm:text-sm font-medium text-[#EFFE00] tracking-wide">
                  Official Instagram
                </span>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center gap-6 mb-7">
                <VexoraLogo size="md" animated={false} className="shrink-0" />
                <div>
                  <h2 className="font-display font-black text-3xl sm:text-4xl text-white tracking-tight">
                    {BRAND.instagramHandle}
                  </h2>
                  <p className="mt-1.5 text-sm font-medium text-neutral-300 tracking-wide">
                    {BRAND.tagline}
                  </p>
                </div>
              </div>

              <p className="text-sm sm:text-base text-neutral-400 leading-relaxed max-w-xl mb-8">
                Follow our official Instagram account for our latest AI videos, reels, creative
                experiments, and promotional drops straight from the VEXORA studio.
              </p>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                <a
                  href={BRAND.instagramUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-2.5 px-6 py-3.5 rounded-lg bg-[#EFFE00] text-[#050505] text-sm sm:text-base font-bold neon-glow-btn hover:bg-white whitespace-nowrap"
                >
                  <Instagram className="w-4 h-4" aria-hidden="true" />
                  <span>Follow {BRAND.instagramHandle}</span>
                </a>

                <button
                  type="button"
                  onClick={handleCopyHandle}
                  className="inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-lg border border-white/15 bg-white/5 text-white text-sm font-semibold hover:border-[#EFFE00]/60 hover:text-[#EFFE00] transition-colors whitespace-nowrap cursor-pointer"
                >
                  {copied ? (
                    <>
                      <Check className="w-4 h-4 text-[#EFFE00]" aria-hidden="true" />
                      <span>Handle Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-4 h-4" aria-hidden="true" />
                      <span>Copy Handle</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Honest Live Feed Card — Never invents posts or follower counts */}
            <div className="lg:col-span-5 border-t lg:border-t-0 lg:border-l border-white/10 bg-[#070707] p-8 sm:p-10 lg:p-12 flex flex-col justify-between">
              <div>
                <p className="text-xs font-medium text-neutral-400 mb-3">Latest Posts</p>
                <h3 className="font-display font-bold text-2xl text-white leading-snug mb-3">
                  Watch live content directly on Instagram.
                </h3>
                <p className="text-sm text-neutral-400 leading-relaxed">
                  To keep this page authentic, we never display fabricated posts or estimated
                  follower counts. Visit our official Instagram profile to browse the latest live
                  reels and published work.
                </p>
              </div>

              <div className="mt-8 space-y-3 border-t border-white/10 pt-6">
                <a
                  href={BRAND.instagramUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-between py-3 px-4 rounded-xl bg-white/[0.03] border border-white/10 hover:border-[#EFFE00]/50 text-white hover:text-[#EFFE00] transition-colors group"
                >
                  <span className="text-sm font-medium">Open Official Profile</span>
                  <ArrowUpRight
                    className="w-4 h-4 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                    aria-hidden="true"
                  />
                </a>

                <a
                  href={BRAND.instagramReelsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-between py-3 px-4 rounded-xl bg-white/[0.03] border border-white/10 hover:border-[#EFFE00]/50 text-white hover:text-[#EFFE00] transition-colors group"
                >
                  <span className="text-sm font-medium">Browse Latest Reels</span>
                  <ArrowUpRight
                    className="w-4 h-4 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                    aria-hidden="true"
                  />
                </a>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
