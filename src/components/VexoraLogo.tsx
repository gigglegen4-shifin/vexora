interface VexoraLogoProps {
  size?: 'sm' | 'md' | 'hero';
  animated?: boolean;
  className?: string;
}

const SIZE_MAP = {
  sm: {
    container: 'w-11 h-11',
    text: 'text-[9px] tracking-[0.14em]',
    ringPad: 'inset-[-3px]',
  },
  md: {
    container: 'w-20 h-20',
    text: 'text-[15px] tracking-[0.16em]',
    ringPad: 'inset-[-5px]',
  },
  hero: {
    container: 'w-28 h-28 sm:w-32 sm:h-32 md:w-36 md:h-36',
    text: 'text-[19px] sm:text-[22px] md:text-[24px] tracking-[0.18em]',
    ringPad: 'inset-[-8px]',
  },
};

export function VexoraLogo({ size = 'md', animated = true, className = '' }: VexoraLogoProps) {
  const styles = SIZE_MAP[size];

  return (
    <div
      className={`relative inline-flex items-center justify-center select-none ${styles.container} ${className}`}
      role="img"
      aria-label="VEXORA circular brand emblem"
    >
      {/* Ambient soft neon-yellow halo */}
      {size !== 'sm' && (
        <div
          aria-hidden="true"
          className="absolute inset-[-14px] rounded-full bg-[#EFFE00]/15 blur-2xl pointer-events-none"
        />
      )}

      {/* Animated orbiting neon-yellow arc ring */}
      {animated && (
        <svg
          aria-hidden="true"
          viewBox="0 0 120 120"
          className={`absolute ${styles.ringPad} w-[calc(100%+16px)] h-[calc(100%+16px)] pointer-events-none animate-vexora-orbit`}
          style={size === 'sm' ? { width: 'calc(100% + 6px)', height: 'calc(100% + 6px)' } : size === 'md' ? { width: 'calc(100% + 10px)', height: 'calc(100% + 10px)' } : undefined}
        >
          <circle
            cx="60"
            cy="60"
            r="56"
            fill="none"
            stroke="rgba(255,255,255,0.12)"
            strokeWidth="1"
          />
          <circle
            cx="60"
            cy="60"
            r="56"
            fill="none"
            stroke="#EFFE00"
            strokeWidth="2"
            strokeDasharray="74 280"
            strokeLinecap="round"
          />
        </svg>
      )}

      {/* Secondary counter-rotating micro arc for hero emblem */}
      {animated && size === 'hero' && (
        <svg
          aria-hidden="true"
          viewBox="0 0 140 140"
          className="absolute inset-[-16px] w-[calc(100%+32px)] h-[calc(100%+32px)] pointer-events-none animate-vexora-orbit-reverse opacity-60"
        >
          <circle
            cx="70"
            cy="70"
            r="67"
            fill="none"
            stroke="#EFFE00"
            strokeWidth="0.9"
            strokeDasharray="24 190 12 190"
            strokeLinecap="round"
          />
        </svg>
      )}

      {/* Solid black circular core with bold white VEXORA typography */}
      <div className="relative z-10 w-full h-full rounded-full bg-[#050505] border border-white/25 flex items-center justify-center shadow-[0_0_24px_rgba(0,0,0,0.85),inset_0_0_18px_rgba(255,255,255,0.06)]">
        <span
          className={`font-display font-black text-white leading-none pl-[0.14em] ${styles.text}`}
        >
          VEXORA
        </span>
      </div>
    </div>
  );
}
