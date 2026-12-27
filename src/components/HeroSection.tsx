import { useState } from 'react';
import { ArrowDownRight, ArrowRight } from 'lucide-react';
import { BRAND } from '../data/agencyData';
import { VexoraLogo } from './VexoraLogo';

interface HeroSectionProps {
  onExploreClick: () => void;
  onContactClick: () => void;
}

const MARQUEE_ITEMS = [
  'AI Promotional Videos',
  'AI Advertisements',
  'Instagram Reels',
  'Business Posters',
  'AI Image Generation',
  'Social Media Content',
  'Creative Branding',
];

export function HeroSection({ onExploreClick, onContactClick }: HeroSectionProps) {
  const [heroImgFailed, setHeroImgFailed] = useState(false);

  return (
    <section
      id="top"
      className="relative min-h-[100svh] flex flex-col justify-between overflow-hidden bg-[#050505]"
    >
      {/* Full-bleed cinematic AI background */}
      <div className="absolute inset-0 z-0 overflow-hidden">
        {!heroImgFailed ? (
          <img
            src={BRAND.heroImage}
            alt="Futuristic obsidian studio stage illuminated by volumetric neon yellow light beams"
            referrerPolicy="no-referrer"
            onError={() => setHeroImgFailed(true)}
            className="w-full h-full object-cover object-center opacity-70 scale-[1.03]"
          />
        ) : (
          <div
            aria-hidden="true"
            className="w-full h-full bg-[radial-gradient(ellipse_at_top,rgba(239,254,0,0.22),rgba(5,5,5,0.95)_62%)]"
          />
        )}

        {/* Measured contrast scrims */}
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-b from-[#050505]/75 via-[#050505]/50 to-[#050505]"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-[radial-gradient(circle_at_50%_38%,rgba(239,254,0,0.14),transparent_48%)] pointer-events-none"
        />
        {/* Subtle fine architectural grid texture */}
        <div
          aria-hidden="true"
          className="absolute inset-0 opacity-[0.07] pointer-events-none bg-[linear-gradient(to_right,rgba(255,255,255,0.35)_1px,transparent_1px),linear-gradient(to_bottom,rgba(255,255,255,0.35)_1px,transparent_1px)] bg-[size:64px_64px]"
        />
      </div>

      {/* Main centered focal composition */}
      <div className="relative z-10 flex-1 flex flex-col items-center justify-center text-center px-5 sm:px-8 pt-28 pb-14 max-w-5xl mx-auto w-full">
        {/* Animated circular VEXORA logo emblem */}
        <div className="animate-vexora-float mb-8 sm:mb-10">
          <div className="animate-vexora-fade-up" style={{ animationDelay: '60ms' }}>
            <VexoraLogo size="hero" animated />
          </div>
        </div>

        {/* Quiet unboxed tagline */}
        <p
          className="animate-vexora-fade-up text-xs sm:text-sm font-medium tracking-[0.22em] text-[#EFFE00] mb-5"
          style={{ animationDelay: '140ms' }}
        >
          {BRAND.tagline}
        </p>

        {/* Main Hero Heading */}
        <h1
          className="animate-vexora-fade-up font-display font-black text-white text-balance leading-[1.02] tracking-[-0.03em] text-[clamp(2.5rem,6.2vw,5.25rem)] max-w-4xl"
          style={{ animationDelay: '220ms' }}
        >
          Turn Your Ideas Into{' '}
          <span className="text-[#EFFE00] drop-shadow-[0_0_32px_rgba(239,254,0,0.28)]">
            Reality.
          </span>
        </h1>

        {/* Subtitle */}
        <p
          className="animate-vexora-fade-up mt-6 text-base sm:text-lg md:text-xl text-neutral-300 max-w-2xl leading-relaxed"
          style={{ animationDelay: '300ms' }}
        >
          Welcome to VEXORA – Where Artificial Intelligence Meets Creativity.
        </p>

        {/* Primary & Secondary CTAs */}
        <div
          className="animate-vexora-fade-up mt-9 sm:mt-11 flex flex-col sm:flex-row items-center justify-center gap-4 w-full sm:w-auto"
          style={{ animationDelay: '380ms' }}
        >
          <button
            type="button"
            onClick={onExploreClick}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2.5 px-7 py-3.5 rounded-lg bg-[#EFFE00] text-[#050505] text-sm sm:text-base font-bold whitespace-nowrap shrink-0 neon-glow-btn hover:bg-white cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#EFFE00]"
          >
            <span>Explore Our Services</span>
            <ArrowDownRight className="w-4 h-4" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={onContactClick}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2.5 px-7 py-3.5 rounded-lg vexora-glass text-white text-sm sm:text-base font-semibold whitespace-nowrap shrink-0 hover:border-[#EFFE00]/60 hover:text-[#EFFE00] transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#EFFE00]"
          >
            <span>Contact Us</span>
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Unboxed metadata strip */}
        <div
          className="animate-vexora-fade-up mt-10 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-xs sm:text-sm text-neutral-400"
          style={{ animationDelay: '460ms' }}
        >
          <a
            href={BRAND.instagramUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="hover:text-[#EFFE00] transition-colors"
          >
            {BRAND.instagramHandle}
          </a>
          <span aria-hidden="true" className="text-neutral-600">
            ·
          </span>
          <span>Packages from <strong className="font-mono tabular-nums text-white font-medium">{BRAND.starterPrice}</strong></span>
          <span aria-hidden="true" className="text-neutral-600">
            ·
          </span>
          <span>24–72 hr typical delivery</span>
        </div>
      </div>

      {/* Subtle animated capability marquee ribbon */}
      <div className="relative z-10 border-y border-white/10 bg-[#080808]/80 backdrop-blur-md py-3.5 overflow-hidden">
        <div className="flex w-max animate-vexora-marquee whitespace-nowrap">
          {[...MARQUEE_ITEMS, ...MARQUEE_ITEMS].map((item, idx) => (
            <div key={`${item}-${idx}`} className="flex items-center text-xs sm:text-sm text-neutral-300 font-medium tracking-wide">
              <span className="px-6">{item}</span>
              <span aria-hidden="true" className="text-[#EFFE00]">
                ✦
              </span>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
