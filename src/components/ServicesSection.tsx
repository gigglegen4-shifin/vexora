import { ArrowUpRight } from 'lucide-react';
import { SERVICES } from '../data/agencyData';

interface ServicesSectionProps {
  onSelectService: (serviceTitle: string) => void;
}

export function ServicesSection({ onSelectService }: ServicesSectionProps) {
  return (
    <section
      id="services"
      className="relative py-20 sm:py-28 px-5 sm:px-8 bg-[#080808] border-y border-white/10 overflow-hidden"
    >
      {/* Subtle neon radial glow */}
      <div
        aria-hidden="true"
        className="absolute top-0 right-1/4 w-[480px] h-[480px] rounded-full bg-[#EFFE00]/[0.05] blur-[120px] pointer-events-none"
      />

      <div className="relative z-10 max-w-7xl mx-auto">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-12 sm:mb-14">
          <div>
            <p className="text-xs sm:text-sm font-medium text-[#EFFE00] mb-3 tracking-wide">
              Our Services
            </p>
            <h2 className="font-display font-bold text-3xl sm:text-4xl lg:text-[2.75rem] tracking-tight text-white text-balance">
              Creative production built for modern growth.
            </h2>
          </div>
          <p className="text-sm sm:text-base text-neutral-400 max-w-md leading-relaxed">
            Pick any service below to request a custom concept, sample direction, or campaign quote.
          </p>
        </div>

        {/* Asymmetric bento grid for all 7 requested services */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-6 gap-5">
          {SERVICES.map((service, idx) => {
            // Dynamic asymmetric spans across the 6-column desktop grid
            let spanClass = 'lg:col-span-2';
            if (idx === 0 || idx === 1) spanClass = 'lg:col-span-3';
            else if (idx === 6) spanClass = 'md:col-span-2 lg:col-span-2';

            return (
              <div
                key={service.id}
                className={`${spanClass} vexora-glass vexora-glass-hover rounded-2xl p-7 sm:p-8 flex flex-col justify-between group relative overflow-hidden`}
              >
                <div>
                  <div className="flex items-center justify-between gap-4 mb-6">
                    <span className="font-mono tabular-nums text-xs text-[#EFFE00]">
                      {service.index}.
                    </span>
                    <span className="text-xs text-neutral-400 font-medium">
                      {service.deliverable}
                    </span>
                  </div>

                  <h3
                    className={`font-display font-bold text-white leading-snug mb-3 group-hover:text-[#EFFE00] transition-colors ${
                      service.featured ? 'text-2xl sm:text-[1.65rem]' : 'text-xl'
                    }`}
                  >
                    {service.title}
                  </h3>

                  <p className="text-sm sm:text-[15px] text-neutral-400 leading-relaxed">
                    {service.description}
                  </p>
                </div>

                <div className="mt-8 pt-5 border-t border-white/10 flex items-center justify-between gap-4">
                  <span className="text-xs text-neutral-500">
                    Typical delivery:{' '}
                    <span className="font-mono tabular-nums text-neutral-300">
                      {service.turnaround}
                    </span>
                  </span>

                  <button
                    type="button"
                    onClick={() => onSelectService(service.title)}
                    className="inline-flex items-center gap-1.5 text-sm font-semibold text-white group-hover:text-[#EFFE00] transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#EFFE00]"
                  >
                    <span>Book Service</span>
                    <ArrowUpRight
                      className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                      aria-hidden="true"
                    />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
