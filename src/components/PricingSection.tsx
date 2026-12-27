import { ArrowRight, Check, MessageCircle } from 'lucide-react';
import { BRAND, buildWhatsAppUrl } from '../data/agencyData';

interface PricingSectionProps {
  onSelectPackage: (serviceTitle: string) => void;
}

const STARTER_INCLUDES = [
  '1 AI promotional video, reel, or high-impact ad poster',
  'Custom brand styling in your colors & typography',
  'Optimized aspect ratio for Instagram, WhatsApp & ads',
  '1 round of refinement before final delivery',
  'Fast 24–48 hour turnaround after brief confirmation',
];

const CUSTOM_SCOPES = [
  {
    name: 'Growth Content Pack',
    detail: 'Multiple reels, ad creatives, and promotional posters for monthly campaigns.',
    serviceKey: 'Social Media Content',
  },
  {
    name: 'Full Brand Launch Kit',
    detail: 'Hero launch film, visual identity system, logo concept, and social rollout assets.',
    serviceKey: 'Creative Branding',
  },
];

export function PricingSection({ onSelectPackage }: PricingSectionProps) {
  const starterWaUrl = buildWhatsAppUrl(
    `Hi VEXORA! I'm interested in the Starting Promotional Package (${BRAND.starterPrice}). Can we discuss my project?`
  );

  return (
    <section
      id="pricing"
      className="relative py-20 sm:py-28 px-5 sm:px-8 bg-[#080808] border-y border-white/10 overflow-hidden"
    >
      <div
        aria-hidden="true"
        className="absolute -bottom-32 left-1/2 -translate-x-1/2 w-[640px] h-[340px] rounded-full bg-[#EFFE00]/[0.07] blur-[120px] pointer-events-none"
      />

      <div className="relative z-10 max-w-6xl mx-auto">
        <div className="text-center max-w-2xl mx-auto mb-12 sm:mb-14">
          <p className="text-xs sm:text-sm font-medium text-[#EFFE00] mb-3 tracking-wide">
            Pricing
          </p>
          <h2 className="font-display font-bold text-3xl sm:text-4xl lg:text-[2.75rem] tracking-tight text-white text-balance">
            Launch your next campaign without agency bloat.
          </h2>
          <p className="mt-4 text-sm sm:text-base text-neutral-400 leading-relaxed">
            Clear starting pricing designed for businesses, startups, and creators ready to stand out.
          </p>
        </div>

        {/* Highlighted Starting Promotional Package */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          <div className="lg:col-span-7 rounded-2xl border border-[#EFFE00]/45 bg-[#0F0F0F]/90 backdrop-blur-xl p-8 sm:p-10 flex flex-col justify-between shadow-[0_0_60px_rgba(239,254,0,0.08)]">
            <div>
              <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
                <span className="text-xs sm:text-sm font-semibold text-[#EFFE00] tracking-wide">
                  Starting Promotional Package
                </span>
                <span className="text-xs text-neutral-400">One-time project fee</span>
              </div>

              <div className="flex items-baseline gap-2.5 mb-4">
                <span className="font-display font-black text-5xl sm:text-6xl text-white tabular-nums tracking-tight">
                  {BRAND.starterPrice}
                </span>
                <span className="text-sm sm:text-base text-neutral-400">starting price</span>
              </div>

              <p className="text-sm sm:text-base text-neutral-300 leading-relaxed max-w-lg">
                Perfect for launching a product, promoting a special offer, or testing how AI-crafted
                creative performs for your business.
              </p>

              <ul className="mt-8 space-y-3.5 border-t border-white/10 pt-7">
                {STARTER_INCLUDES.map((feature) => (
                  <li key={feature} className="flex items-start gap-3 text-sm sm:text-[15px] text-neutral-200">
                    <Check
                      className="w-4 h-4 text-[#EFFE00] shrink-0 mt-1"
                      aria-hidden="true"
                    />
                    <span>{feature}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="mt-9 flex flex-col sm:flex-row gap-3">
              <a
                href={starterWaUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex-1 inline-flex items-center justify-center gap-2.5 px-6 py-3.5 rounded-lg bg-[#EFFE00] text-[#050505] text-sm sm:text-base font-bold neon-glow-btn hover:bg-white whitespace-nowrap"
              >
                <MessageCircle className="w-4 h-4" aria-hidden="true" />
                <span>WhatsApp Enquiry</span>
              </a>

              <button
                type="button"
                onClick={() => onSelectPackage('Starter Promotional Package (₹999)')}
                className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-lg border border-white/15 bg-white/5 text-white text-sm sm:text-base font-semibold hover:border-[#EFFE00]/60 hover:text-[#EFFE00] transition-colors whitespace-nowrap cursor-pointer"
              >
                <span>Use Contact Form</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* Custom scope guidance panel */}
          <div className="lg:col-span-5 flex flex-col gap-5">
            {CUSTOM_SCOPES.map((scope) => (
              <div
                key={scope.name}
                className="flex-1 vexora-glass vexora-glass-hover rounded-2xl p-7 sm:p-8 flex flex-col justify-between"
              >
                <div>
                  <span className="text-xs text-neutral-400 font-medium block mb-2">
                    Custom Quote
                  </span>
                  <h3 className="font-display font-bold text-xl text-white mb-2.5">
                    {scope.name}
                  </h3>
                  <p className="text-sm text-neutral-400 leading-relaxed">{scope.detail}</p>
                </div>

                <div className="mt-6 pt-5 border-t border-white/10 flex items-center justify-between">
                  <span className="text-xs text-neutral-400">Tailored to deliverables</span>
                  <button
                    type="button"
                    onClick={() => onSelectPackage(scope.serviceKey)}
                    className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#EFFE00] hover:text-white transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <span>Discuss Scope</span>
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
