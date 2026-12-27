export const BRAND = {
  name: 'VEXORA',
  tagline: 'AI CREATE IT, YOU LAUGH AT IT',
  instagramHandle: '@_.ivexora',
  instagramUrl: 'https://www.instagram.com/_.ivexora/',
  instagramReelsUrl: 'https://www.instagram.com/_.ivexora/reels/',
  whatsappDisplay: '+91 9747119990',
  whatsappNumber: '919747119990',
  whatsappUrl: 'https://wa.me/919747119990',
  email: 'mhdshifin615@gmail.com',
  emailUrl: 'mailto:mhdshifin615@gmail.com',
  starterPrice: '₹999',
  heroImage: '/src/assets/images/hero_vexora_ai_stage_1797768252127.jpg',
} as const;

export function buildWhatsAppUrl(message: string): string {
  return `https://wa.me/${BRAND.whatsappNumber}?text=${encodeURIComponent(message)}`;
}

export interface ServiceItem {
  id: string;
  index: string;
  title: string;
  description: string;
  deliverable: string;
  turnaround: string;
  featured?: boolean;
}

export const SERVICES: ServiceItem[] = [
  {
    id: 'ai-promo-videos',
    index: '01',
    title: 'AI Promotional Videos',
    description:
      'High-impact commercial films engineered with AI cinematography, bold sound design, and razor-sharp pacing tailored to capture attention in the first two seconds.',
    deliverable: '16:9 or 9:16 4K Cut',
    turnaround: '24–72 hrs',
    featured: true,
  },
  {
    id: 'ai-advertisements',
    index: '02',
    title: 'AI Advertisements',
    description:
      'Performance-focused ad creatives built for product launches, Meta campaigns, and YouTube pre-rolls without the cost of traditional studio shoots.',
    deliverable: 'Multi-ratio Ad Pack',
    turnaround: '24–48 hrs',
    featured: true,
  },
  {
    id: 'instagram-reels',
    index: '03',
    title: 'Instagram Reels',
    description:
      'Scroll-stopping vertical reels with kinetic transitions, viral hooks, and rhythmic editing built to earn saves, shares, and organic reach.',
    deliverable: '9:16 Vertical Master',
    turnaround: '24 hrs',
  },
  {
    id: 'business-posters',
    index: '04',
    title: 'Business Promotional Posters',
    description:
      'Bold campaign posters, offer announcements, and product showcase graphics crafted with sharp contrast and clean typographic hierarchy.',
    deliverable: 'Print & Social Ready',
    turnaround: '12–24 hrs',
  },
  {
    id: 'ai-image-generation',
    index: '05',
    title: 'AI Image Generation',
    description:
      'Bespoke studio-grade visuals, product mockups, and editorial campaign photography generated specifically for your brand palette and audience.',
    deliverable: 'High-Res PNG / JPG',
    turnaround: '12–24 hrs',
  },
  {
    id: 'social-media-content',
    index: '06',
    title: 'Social Media Content',
    description:
      'Cohesive monthly or campaign visual packs including carousels, stories, and reel covers designed to keep your feed sharp and recognizable.',
    deliverable: 'Campaign Content Set',
    turnaround: '2–4 days',
  },
  {
    id: 'creative-branding',
    index: '07',
    title: 'Creative Branding',
    description:
      'Distinctive visual identities, logo systems, color direction, and launch kits that give startups and creators an unforgettable digital presence.',
    deliverable: 'Brand Identity Kit',
    turnaround: '3–5 days',
  },
];

export type PortfolioCategory = 'All' | 'AI Videos' | 'Advertisements' | 'Posters' | 'Reels';

export interface PortfolioItem {
  id: string;
  title: string;
  category: Exclude<PortfolioCategory, 'All'>;
  serviceMatch: string;
  duration?: string;
  format: string;
  summary: string;
  directionNotes: string;
  image?: string;
  aspectClass: string;
  spanClass: string;
  isVideo: boolean;
  isTypographicArtwork?: boolean;
}

export const PORTFOLIO_CATEGORIES: PortfolioCategory[] = [
  'All',
  'AI Videos',
  'Advertisements',
  'Posters',
  'Reels',
];

export const PORTFOLIO_ITEMS: PortfolioItem[] = [
  {
    id: 'concept-hypercar',
    title: 'Midnight Drive Launch Film',
    category: 'AI Videos',
    serviceMatch: 'AI Promotional Videos',
    duration: '0:30',
    format: '16:9 Cinema · 4K',
    summary:
      'Concept automotive launch film blending wet-basalt reflections, drifting studio haze, and neon-yellow silhouette rim lighting.',
    directionNotes: 'Studio showcase concept · Kinetic pacing & custom lighting pass',
    image: '/src/assets/images/portfolio_video_hypercar_1797768252663.jpg',
    aspectClass: 'aspect-video',
    spanClass: 'md:col-span-2',
    isVideo: true,
  },
  {
    id: 'concept-fashion-poster',
    title: 'Solar Halo Campaign Poster',
    category: 'Posters',
    serviceMatch: 'Business Promotional Posters',
    format: '3:4 Editorial Poster',
    summary:
      'High-contrast portrait poster using stark monochrome tailoring framed against a glowing neon-yellow geometric halo.',
    directionNotes: 'Studio showcase concept · Print & Instagram feed optimized',
    image: '/src/assets/images/portfolio_poster_fashion_1797768251130.jpg',
    aspectClass: 'aspect-[3/4]',
    spanClass: 'md:col-span-1',
    isVideo: false,
  },
  {
    id: 'concept-reel-cafe',
    title: 'Obsidian Brew Slow-Mo Reel',
    category: 'Reels',
    serviceMatch: 'Instagram Reels',
    duration: '0:15',
    format: '9:16 Vertical Reel',
    summary:
      'High-energy café commercial reel capturing suspended espresso splashes and backlit golden steam in dramatic slow motion.',
    directionNotes: 'Studio showcase concept · Built for Instagram Reels hooks',
    image: '/src/assets/images/portfolio_reel_cafe_1797768256130.jpg',
    aspectClass: 'aspect-[9/16] max-h-[520px] md:max-h-none md:aspect-[3/4]',
    spanClass: 'md:col-span-1',
    isVideo: true,
  },
  {
    id: 'concept-ad-sneaker',
    title: 'Zero-Gravity Drop Ad',
    category: 'Advertisements',
    serviceMatch: 'AI Advertisements',
    duration: '0:20',
    format: '4:3 Campaign Ad',
    summary:
      'Product drop advertisement floating sculptural black footwear above dark rippling obsidian water for instant visual punch.',
    directionNotes: 'Studio showcase concept · Paid social & launch banner',
    image: '/src/assets/images/portfolio_ad_sneaker_1797768252709.jpg',
    aspectClass: 'aspect-[4/3]',
    spanClass: 'md:col-span-2',
    isVideo: true,
  },
  {
    id: 'concept-watch-film',
    title: 'Chrono Edge Macro Teaser',
    category: 'AI Videos',
    serviceMatch: 'AI Promotional Videos',
    duration: '0:24',
    format: '16:9 Product Teaser',
    summary:
      'Macro horology commercial spotlighting brushed black titanium mechanics illuminated by sweeping electric yellow light trails.',
    directionNotes: 'Studio showcase concept · High-luxury product reveal',
    image: '/src/assets/images/portfolio_video_watch_1797768252735.jpg',
    aspectClass: 'aspect-video',
    spanClass: 'md:col-span-2',
    isVideo: true,
  },
  {
    id: 'concept-drop-poster',
    title: 'Kinetic Typography Launch Poster',
    category: 'Posters',
    serviceMatch: 'Creative Branding',
    format: '4:5 Brand Poster',
    summary:
      'Minimalist brutalist poster study crafted with bold Swiss grid typography, sharp diagonal cuts, and VEXORA neon-yellow accents.',
    directionNotes: 'Studio showcase concept · Event & brand announcement system',
    aspectClass: 'aspect-[4/5] md:aspect-auto md:h-full',
    spanClass: 'md:col-span-1',
    isVideo: false,
    isTypographicArtwork: true,
  },
];

export interface WhyItem {
  index: string;
  title: string;
  description: string;
}

export const WHY_CHOOSE: WhyItem[] = [
  {
    index: '01',
    title: 'Advanced AI Creativity',
    description:
      'We pair cutting-edge generative AI workflows with human art direction so every frame looks intentional and original.',
  },
  {
    index: '02',
    title: 'Affordable Pricing',
    description:
      'Agency-grade promotional content starting at ₹999—built for ambitious startups, local businesses, and creators.',
  },
  {
    index: '03',
    title: 'Professional Results',
    description:
      'Clean typography, sharp lighting, calibrated color grading, and export formats ready for ads, reels, and print.',
  },
  {
    index: '04',
    title: 'Fast Delivery',
    description:
      'Skip multi-week production delays. Most promotional posters, reels, and ad creatives are delivered in 24 to 72 hours.',
  },
  {
    index: '05',
    title: 'Unique Ideas',
    description:
      'Bold hooks, memorable humor, and striking visual concepts that break through repetitive social media templates.',
  },
  {
    index: '06',
    title: 'Business Growth',
    description:
      'Every visual is structured to spark attention, drive direct enquiries, and convert casual scrollers into paying customers.',
  },
];

export const SERVICE_OPTIONS = [
  'Starter Promotional Package (₹999)',
  ...SERVICES.map((service) => service.title),
  'Custom Campaign Bundle',
];
