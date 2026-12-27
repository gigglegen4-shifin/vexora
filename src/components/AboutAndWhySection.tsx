import { BRAND, WHY_CHOOSE } from '../data/agencyData';

export function AboutAndWhySection() {
  return (
    <section id="about" className="relative py-20 sm:py-28 px-5 sm:px-8 bg-[#050505]">
      <div className="max-w-7xl mx-auto">
        {/* About VEXORA — Editorial Split */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-16 items-start pb-20 sm:pb-24 border-b border-white/10">
          <div className="lg:col-span-5">
            <p className="text-xs sm:text-sm font-medium text-[#EFFE00] mb-4 tracking-wide">
              About VEXORA
            </p>
            <h2 className="font-display font-bold text-3xl sm:text-4xl lg:text-[2.75rem] leading-[1.08] tracking-tight text-white text-balance">
              Built for brands that refuse to blend in.
            </h2>
          </div>

          <div className="lg:col-span-7 space-y-5 text-base sm:text-lg text-neutral-300 leading-relaxed max-w-2xl">
            <p>
              VEXORA is an AI-powered creative agency focused on crafting bold, engaging digital
              content that grabs attention and helps businesses grow faster—without traditional
              studio budgets or multi-week delays.
            </p>
            <p className="text-neutral-400">
              From punchy promotional videos and high-contrast campaign posters to viral Instagram
              reels and complete brand visuals, we combine advanced AI production tools with sharp
              creative direction and humor so your brand stands out on every screen.
            </p>
            <div className="pt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-neutral-300">
              <span className="font-medium text-white">{BRAND.tagline}</span>
              <span aria-hidden="true" className="text-neutral-600">
                ·
              </span>
              <a
                href={BRAND.instagramUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-[#EFFE00] hover:underline underline-offset-4"
              >
                Official Instagram {BRAND.instagramHandle}
              </a>
            </div>
          </div>
        </div>

        {/* Why Choose VEXORA? — Hairline Grid */}
        <div id="why-us" className="pt-20 sm:pt-24">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-12 sm:mb-14">
            <div>
              <p className="text-xs sm:text-sm font-medium text-[#EFFE00] mb-3 tracking-wide">
                Why Choose VEXORA?
              </p>
              <h2 className="font-display font-bold text-3xl sm:text-4xl tracking-tight text-white text-balance">
                Speed of AI. Taste of a creative studio.
              </h2>
            </div>
            <p className="text-sm sm:text-base text-neutral-400 max-w-md leading-relaxed">
              Every project is built around clarity, original storytelling, and real promotional
              impact for your business.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 border-t border-l border-white/10">
            {WHY_CHOOSE.map((item) => (
              <article
                key={item.index}
                className="p-7 sm:p-8 border-r border-b border-white/10 bg-[#080808]/60 hover:bg-[#101010] transition-colors duration-200 group"
              >
                <span className="font-mono tabular-nums text-xs text-[#EFFE00] block mb-5">
                  {item.index}
                </span>
                <h3 className="font-display font-bold text-xl text-white mb-3 group-hover:text-[#EFFE00] transition-colors">
                  {item.title}
                </h3>
                <p className="text-sm sm:text-[15px] text-neutral-400 leading-relaxed">
                  {item.description}
                </p>
              </article>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
