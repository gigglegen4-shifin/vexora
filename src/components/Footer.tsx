import { BRAND } from '../data/agencyData';
import { VexoraLogo } from './VexoraLogo';

export function Footer() {
  return (
    <footer className="bg-[#050505] border-t border-white/10 py-14 px-5 sm:px-8">
      <div className="max-w-7xl mx-auto flex flex-col items-center text-center gap-6">
        <div className="flex flex-col items-center gap-4">
          <VexoraLogo size="sm" animated={false} />
          <div>
            <p className="font-display font-black text-2xl tracking-[0.16em] text-white">
              {BRAND.name}
            </p>
            <p className="mt-2 text-xs sm:text-sm font-medium tracking-[0.2em] text-[#EFFE00]">
              {BRAND.tagline}
            </p>
          </div>
        </div>

        <nav
          aria-label="Footer social and contact links"
          className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-sm text-neutral-300"
        >
          <a
            href={BRAND.instagramUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="hover:text-[#EFFE00] transition-colors"
          >
            Instagram
          </a>
          <span aria-hidden="true" className="text-neutral-700">
            |
          </span>
          <a
            href={BRAND.whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="hover:text-[#EFFE00] transition-colors"
          >
            WhatsApp
          </a>
          <span aria-hidden="true" className="text-neutral-700">
            |
          </span>
          <a href={BRAND.emailUrl} className="hover:text-[#EFFE00] transition-colors">
            Gmail
          </a>
        </nav>

        <p className="text-xs text-neutral-500 pt-2">
          © 2026 {BRAND.name}. All rights reserved.
        </p>
      </div>
    </footer>
  );
}
