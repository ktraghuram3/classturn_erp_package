import { parsePortraitKey, PortraitArchetype } from './avatarResolver';

/**
 * Deterministic, zero-dependency studio portrait SVG generator.
 * Produces a 100% unique, warm editorial portrait data URI for every single person
 * (69+ staff, 560+ students, parents, alumni, visitors) with role- & gender-accurate
 * hairstyles, attire, skin tones, glasses, facial hair, and studio backdrops.
 */

const DATA_URI_CACHE = new Map<string, string>();

// FNV-1a 32-bit hash + xorshift32 PRNG for uniform feature distribution
function hashString(input: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0 || 0x9e3779b9;
}

function createRng(seedStr: string) {
  let x = hashString(seedStr);
  const next = () => {
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    return (x >>> 0) / 4294967296;
  };
  const pick = <T,>(arr: readonly T[]): T => arr[Math.floor(next() * arr.length) % arr.length];
  const chance = (p: number) => next() < p;
  const int = (min: number, max: number) => min + Math.floor(next() * (max - min + 1));
  return { next, pick, chance, int };
}

// 18 tasteful architectural studio backdrop pairs [topColor, bottomColor, accentCircle]
const STUDIO_BACKDROPS: ReadonlyArray<readonly [string, string, string]> = [
  ['#e6f4f1', '#cbe7e1', '#b2dbd2'],
  ['#eaf0f8', '#d2dff0', '#bccfe8'],
  ['#f6efe6', '#eadac6', '#dfcaaf'],
  ['#eef2eb', '#d8e3d0', '#c4d5b8'],
  ['#f5ebf0', '#e7d2dd', '#dbbace'],
  ['#edf3f6', '#d6e3ea', '#c1d5df'],
  ['#f7f1e3', '#ebdcb8', '#e0cc9c'],
  ['#efeef7', '#dcd9ec', '#cbc6e3'],
  ['#e9f3ee', '#cfe5db', '#b7d7c8'],
  ['#f5ece8', '#e8d5cc', '#dcc1b5'],
  ['#ebf2f5', '#d3e3ea', '#bdd5df'],
  ['#f2f0e6', '#e2decb', '#d4ceb4'],
  ['#eaf4f6', '#cde4e9', '#b5d6de'],
  ['#f3edf5', '#e2d5e8', '#d4c0dd'],
  ['#edf4ec', '#d5e6d3', '#bfd9bc'],
  ['#f7eee9', '#ecd7cc', '#e1c3b4'],
  ['#ecf1f7', '#d5e0ee', '#c0d0e4'],
  ['#f1f3eb', '#dde2cf', '#ccd3b8'],
];

// 8 natural warm South Asian & global skin tone palettes [base, shadow, blush]
const SKIN_PALETTES: ReadonlyArray<readonly [string, string, string]> = [
  ['#f3cfb6', '#dfa988', '#e69d8a'],
  ['#e9be9c', '#d19973', '#d98c78'],
  ['#dfb089', '#c48960', '#ce806c'],
  ['#d49f76', '#b77a51', '#c1725d'],
  ['#c78e64', '#a86b42', '#b36652'],
  ['#b77c54', '#965c36', '#a25a47'],
  ['#a56b46', '#834e2c', '#914d3c'],
  ['#efc5a6', '#d69d78', '#de9280'],
];

const DARK_HAIR_COLORS = ['#18181b', '#221d1a', '#2b211b', '#33251d', '#1f232a', '#2d2420'] as const;
const SENIOR_HAIR_COLORS = ['#26262a', '#3a3b40', '#4b4e57', '#2c2725', '#555861', '#1f2228'] as const;

const FORMAL_OUTFIT_COLORS = [
  '#1e3a5f', // navy
  '#165b55', // deep teal
  '#334155', // slate charcoal
  '#4c2a4f', // plum
  '#2c4a3e', // forest
  '#5c2d2d', // burgundy
  '#2d3b55', // steel indigo
  '#3f4d3b', // olive slate
  '#5a3e2b', // espresso
  '#1f4959', // ocean slate
  '#47344d', // aubergine
  '#27445c', // prussian blue
] as const;

const CAMPUS_OUTFIT_COLORS = [
  '#167c73', // classturn teal
  '#2563eb', // cobalt
  '#0f766e', // deep cyan
  '#b45309', // amber ochre
  '#7c3aed', // violet
  '#be185d', // rose berry
  '#1d4ed8', // royal blue
  '#047857', // emerald
  '#c2410c', // rust orange
  '#4338ca', // indigo
  '#0369a1', // sky slate
  '#9f1239', // crimson
  '#3f6212', // moss green
  '#6d28d9', // iris
  '#334155', // charcoal
  '#0e7490', // petrol
] as const;

const TIE_OR_BORDER_COLORS = [
  '#d97706',
  '#0d9488',
  '#dc2626',
  '#2563eb',
  '#ca8a04',
  '#7c3aed',
  '#e11d48',
  '#059669',
] as const;

function renderFemaleBackHair(style: number, hairColor: string, hairHighlight: string): string {
  switch (style) {
    case 0: // Long flowing wavy hair
      return `
        <path d="M27 48 C24 72 23 94 28 116 L92 116 C97 94 96 72 93 48 C90 24 76 16 60 16 C44 16 30 24 27 48 Z" fill="${hairColor}" />
        <path d="M31 54 C29 74 30 92 33 110" stroke="${hairHighlight}" stroke-width="2" fill="none" opacity="0.35" stroke-linecap="round"/>
      `;
    case 1: // Neat classic bun
      return `
        <circle cx="60" cy="20" r="14" fill="${hairColor}" />
        <ellipse cx="60" cy="18" rx="9" ry="5" fill="${hairHighlight}" opacity="0.28" />
        <path d="M30 46 C30 26 42 18 60 18 C78 18 90 26 90 46 C90 62 84 74 78 78 L42 78 C36 74 30 62 30 46 Z" fill="${hairColor}" />
      `;
    case 2: // Shoulder-length sleek bob
      return `
        <path d="M28 46 C26 66 28 82 36 88 L84 88 C92 82 94 66 92 46 C90 24 77 16 60 16 C43 16 30 24 28 46 Z" fill="${hairColor}" />
      `;
    case 3: // High side ponytail / braid sweep
      return `
        <path d="M84 34 C98 44 102 68 94 96 C90 104 82 104 80 94 C84 74 84 56 78 44 Z" fill="${hairColor}" />
        <path d="M30 48 C30 26 43 17 60 17 C77 17 90 26 90 48 C88 66 82 76 74 80 L46 80 C38 76 32 66 30 48 Z" fill="${hairColor}" />
      `;
    case 4: // Soft layered curls
      return `
        <circle cx="32" cy="54" r="13" fill="${hairColor}" />
        <circle cx="88" cy="54" r="13" fill="${hairColor}" />
        <circle cx="30" cy="72" r="12" fill="${hairColor}" />
        <circle cx="90" cy="72" r="12" fill="${hairColor}" />
        <circle cx="35" cy="88" r="11" fill="${hairColor}" />
        <circle cx="85" cy="88" r="11" fill="${hairColor}" />
        <path d="M31 44 C31 24 44 16 60 16 C76 16 89 24 89 44 L89 82 L31 82 Z" fill="${hairColor}" />
      `;
    case 5: // Classic half-up long drape
      return `
        <path d="M29 48 C27 72 28 96 34 114 L86 114 C92 96 93 72 91 48 C89 25 77 16 60 16 C43 16 31 25 29 48 Z" fill="${hairColor}" />
        <circle cx="60" cy="24" r="11" fill="${hairColor}" />
      `;
    default: // Low bun with side volume
      return `
        <circle cx="36" cy="78" r="10" fill="${hairColor}" />
        <circle cx="84" cy="78" r="10" fill="${hairColor}" />
        <path d="M29 48 C29 26 42 17 60 17 C78 17 91 26 91 48 C91 66 85 78 78 82 L42 82 C35 78 29 66 29 48 Z" fill="${hairColor}" />
      `;
  }
}

function renderFemaleFrontHair(style: number, hairColor: string, hairHighlight: string): string {
  switch (style % 5) {
    case 0: // Side-swept fringe left
      return `
        <path d="M31 50 C31 27 44 18 60 18 C76 18 89 27 89 50 C84 37 74 31 60 33 C46 35 37 42 31 50 Z" fill="${hairColor}" />
        <path d="M40 27 C48 22 60 21 72 25" stroke="${hairHighlight}" stroke-width="2" fill="none" opacity="0.3" stroke-linecap="round"/>
      `;
    case 1: // Center parted sleek
      return `
        <path d="M31 50 C31 27 44 18 60 18 C76 18 89 27 89 50 C82 38 72 30 60 28 C48 30 38 38 31 50 Z" fill="${hairColor}" />
      `;
    case 2: // Side-swept fringe right
      return `
        <path d="M31 50 C31 27 44 18 60 18 C76 18 89 27 89 50 C83 41 72 34 57 32 C45 31 36 37 31 50 Z" fill="${hairColor}" />
      `;
    case 3: // Soft wispy bangs
      return `
        <path d="M31 48 C31 26 44 17 60 17 C76 17 89 26 89 48 C83 37 75 35 67 36 C63 32 56 32 52 36 C44 35 37 38 31 48 Z" fill="${hairColor}" />
      `;
    default: // Pulled-back neat crown
      return `
        <path d="M32 48 C32 26 44 18 60 18 C76 18 88 26 88 48 C83 35 73 29 60 29 C47 29 37 35 32 48 Z" fill="${hairColor}" />
        <path d="M44 24 Q60 20 76 24" stroke="${hairHighlight}" stroke-width="2.2" fill="none" opacity="0.28" stroke-linecap="round"/>
      `;
  }
}

function renderMaleHair(
  style: number,
  hairColor: string,
  hairHighlight: string,
  silverTemples: boolean
): string {
  const temples = silverTemples
    ? `<path d="M32 46 L35 55 L32 55 Z M88 46 L85 55 L88 55 Z" fill="#cbd5e1" opacity="0.78" />`
    : '';
  switch (style) {
    case 0: // Executive side part
      return `
        <path d="M31 50 C30 31 40 18 60 18 C79 18 90 29 89 50 C85 38 77 33 65 32 C54 31 41 35 35 44 L34 51 Z" fill="${hairColor}" />
        <path d="M43 24 C53 20 67 21 77 26" stroke="${hairHighlight}" stroke-width="2" fill="none" opacity="0.3" stroke-linecap="round"/>
        ${temples}
      `;
    case 1: // Neat short crop
      return `
        <path d="M32 50 C31 32 42 20 60 20 C78 20 89 32 88 50 L84 44 C80 35 72 31 60 31 C48 31 40 35 36 44 Z" fill="${hairColor}" />
        ${temples}
      `;
    case 2: // Textured modern quiff
      return `
        <path d="M32 50 C30 33 38 17 58 15 C74 14 88 24 89 48 C85 37 76 32 62 32 C49 32 40 36 34 49 Z" fill="${hairColor}" />
        <path d="M42 22 C54 18 68 19 78 24" stroke="${hairHighlight}" stroke-width="2.2" fill="none" opacity="0.32" stroke-linecap="round"/>
        ${temples}
      `;
    case 3: // Thick wavy volume
      return `
        <path d="M30 51 C28 34 36 20 50 18 C56 14 68 15 74 19 C86 22 92 34 90 51 C85 38 76 34 62 34 C47 34 38 38 30 51 Z" fill="${hairColor}" />
        ${temples}
      `;
    case 4: // Senior professor classic (slight receding hairline)
      return `
        <path d="M32 52 C32 36 39 24 49 23 C54 27 66 27 71 23 C81 24 88 36 88 52 L84 44 C80 36 73 35 60 35 C47 35 40 36 36 44 Z" fill="${hairColor}" />
        ${temples}
      `;
    case 5: // Short buzz fade
      return `
        <path d="M33 49 C33 32 44 22 60 22 C76 22 87 32 87 49 C84 38 74 33 60 33 C46 33 36 38 33 49 Z" fill="${hairColor}" opacity="0.92" />
        ${temples}
      `;
    default: // Classic brushed back
      return `
        <path d="M31 50 C30 29 43 17 60 17 C77 17 90 29 89 50 C84 37 74 30 60 30 C46 30 36 37 31 50 Z" fill="${hairColor}" />
        <path d="M45 23 Q60 19 75 23" stroke="${hairHighlight}" stroke-width="2" fill="none" opacity="0.3" stroke-linecap="round"/>
        ${temples}
      `;
  }
}

function renderFacialHair(style: number, hairColor: string): string {
  switch (style) {
    case 1: // Neat classic mustache
      return `<path d="M51 74 Q60 70 69 74 Q65 77 60 75 Q55 77 51 74 Z" fill="${hairColor}" opacity="0.88" />`;
    case 2: // Full neat trimmed beard
      return `
        <path d="M37 64 C38 82 47 92 60 92 C73 92 82 82 83 64 C80 73 73 79 60 79 C47 79 40 73 37 64 Z" fill="${hairColor}" opacity="0.82" />
        <path d="M51 74 Q60 70 69 74 Q64 77 60 76 Q56 77 51 74 Z" fill="${hairColor}" opacity="0.9" />
      `;
    case 3: // Light executive stubble
      return `<path d="M39 67 C41 81 49 89 60 89 C71 89 79 81 81 67 C77 76 70 82 60 82 C50 82 43 76 39 67 Z" fill="${hairColor}" opacity="0.28" />`;
    case 4: // Goatee + mustache
      return `
        <path d="M52 74 Q60 71 68 74 Q64 76 60 75 Q56 76 52 74 Z" fill="${hairColor}" opacity="0.85" />
        <path d="M53 84 Q60 91 67 84 Q64 88 60 88 Q56 88 53 84 Z" fill="${hairColor}" opacity="0.78" />
      `;
    default:
      return '';
  }
}

function renderGlasses(style: number): string {
  switch (style) {
    case 1: // Thin round academic frames
      return `
        <g stroke="#334155" stroke-width="1.8" fill="#ffffff" fill-opacity="0.16">
          <circle cx="48" cy="57" r="7.5" />
          <circle cx="72" cy="57" r="7.5" />
          <path d="M55.5 57 Q60 55 64.5 57" fill="none" />
          <path d="M35 55 L40.5 56.5 M79.5 56.5 L85 55" fill="none" />
        </g>
      `;
    case 2: // Classic dark rectangular frames
      return `
        <g stroke="#1e293b" stroke-width="2" fill="#ffffff" fill-opacity="0.14">
          <rect x="40" y="51.5" width="16" height="10.5" rx="3" />
          <rect x="64" y="51.5" width="16" height="10.5" rx="3" />
          <path d="M56 56 L64 56 M35 54 L40 55 M80 55 L85 54" fill="none" />
        </g>
      `;
    case 3: // Warm tortoiseshell / bronze half-rim
      return `
        <g stroke="#78350f" stroke-width="1.8" fill="#fef3c7" fill-opacity="0.12">
          <rect x="40.5" y="52" width="15" height="10" rx="4" />
          <rect x="64.5" y="52" width="15" height="10" rx="4" />
          <path d="M55.5 56 L64.5 56 M35 54.5 L40.5 55.5 M79.5 55.5 L85 54.5" fill="none" />
        </g>
      `;
    default:
      return '';
  }
}

function renderAttire(
  archetype: PortraitArchetype,
  outfitStyle: number,
  outfitColor: string,
  accentColor: string
): string {
  const isFemale = archetype.endsWith('-f');
  const isLeader = archetype.startsWith('leader-');
  const isUniform = archetype.startsWith('uniform-');
  const isStudent = archetype.startsWith('student-');

  if (isUniform) {
    return `
      <path d="M16 120 C18 98 34 89 60 89 C86 89 102 98 104 120 Z" fill="${outfitColor}" />
      <path d="M47 89 L60 103 L73 89" fill="#f8fafc" />
      <path d="M25 97 L39 92 L41 96 L27 101 Z M95 97 L81 92 L79 96 L93 101 Z" fill="${accentColor}" />
      <rect x="70" y="103" width="10" height="5" rx="1.5" fill="#fbbf24" />
    `;
  }

  if (isLeader && !isFemale) {
    // Formal blazer + crisp white shirt + tie
    return `
      <path d="M16 120 C18 97 34 89 60 89 C86 89 102 97 104 120 Z" fill="${outfitColor}" />
      <path d="M48 89 L60 116 L72 89 Z" fill="#ffffff" />
      <path d="M57 93 L63 93 L65 114 L60 118 L55 114 Z" fill="${accentColor}" />
      <path d="M48 89 L42 103 L54 109 M72 89 L78 103 L66 109" fill="none" stroke="#ffffff" stroke-width="1.2" opacity="0.35" />
    `;
  }

  if (isFemale && !isStudent && outfitStyle % 2 === 0) {
    // Graceful saree / ethnic drape with subtle woven border
    return `
      <path d="M16 120 C18 97 34 89 60 89 C86 89 102 97 104 120 Z" fill="${outfitColor}" />
      <path d="M36 91 C48 102 68 108 92 120 L70 120 C52 110 38 102 28 95 Z" fill="${accentColor}" opacity="0.92" />
      <path d="M34 92 C46 103 65 110 86 120" stroke="#fef3c7" stroke-width="1.8" fill="none" opacity="0.7" />
      <ellipse cx="60" cy="91" rx="13" ry="6" fill="none" stroke="#ffffff" stroke-width="1" opacity="0.35" />
    `;
  }

  if (isStudent && outfitStyle % 3 === 0) {
    // Campus hoodie / casual crew with drawstrings
    return `
      <path d="M16 120 C18 97 34 89 60 89 C86 89 102 97 104 120 Z" fill="${outfitColor}" />
      <path d="M46 90 Q60 100 74 90" fill="none" stroke="#ffffff" stroke-width="2" opacity="0.45" />
      <path d="M52 96 L52 112 M68 96 L68 112" stroke="#f8fafc" stroke-width="1.6" stroke-linecap="round" opacity="0.8" />
    `;
  }

  if (outfitStyle % 2 === 1) {
    // Smart blazer / cardigan over light top
    return `
      <path d="M16 120 C18 97 34 89 60 89 C86 89 102 97 104 120 Z" fill="${outfitColor}" />
      <path d="M48 89 L60 112 L72 89 Z" fill="#f8fafc" />
      <path d="M52 93 Q60 99 68 93" fill="none" stroke="${accentColor}" stroke-width="2" opacity="0.7" />
    `;
  }

  // Crisp collared shirt / campus polo
  return `
    <path d="M16 120 C18 97 34 89 60 89 C86 89 102 97 104 120 Z" fill="${outfitColor}" />
    <path d="M47 89 L56 100 L60 95 L64 100 L73 89" fill="#ffffff" opacity="0.9" />
    <line x1="60" y1="95" x2="60" y2="118" stroke="#ffffff" stroke-width="1.2" opacity="0.3" />
    <circle cx="60" cy="104" r="1.3" fill="#ffffff" opacity="0.65" />
    <circle cx="60" cy="112" r="1.3" fill="#ffffff" opacity="0.65" />
  `;
}

function renderMouth(style: number, isFemale: boolean): string {
  const lipColor = isFemale ? '#b5525c' : '#8f473f';
  switch (style) {
    case 0: // Warm open smile
      return `
        <path d="M51 76 Q60 84 69 76 Z" fill="${lipColor}" />
        <path d="M53 76.5 Q60 79.5 67 76.5 Z" fill="#ffffff" opacity="0.9" />
      `;
    case 1: // Confident closed smile
      return `<path d="M52 77 Q60 82.5 68 77" fill="none" stroke="${lipColor}" stroke-width="2.1" stroke-linecap="round" />`;
    case 2: // Gentle subtle smile
      return `<path d="M53.5 77.5 Q60 81 66.5 77.5" fill="none" stroke="${lipColor}" stroke-width="2" stroke-linecap="round" />`;
    default: // Friendly wide grin
      return `<path d="M50.5 76 Q60 83.5 69.5 76" fill="none" stroke="${lipColor}" stroke-width="2.2" stroke-linecap="round" />`;
  }
}

export function generateUniquePortraitSvg(
  photoUrl?: string,
  fallbackName?: string,
  roleHint?: string,
  gender?: string
): string {
  const { archetype, seed } = parsePortraitKey(photoUrl, fallbackName, roleHint, gender);
  const fullSeed = `${archetype}|${seed}|${(fallbackName ?? '').trim().toLowerCase()}`;
  const rng = createRng(fullSeed);

  const isFemale = archetype.endsWith('-f');
  const isSenior = archetype.startsWith('leader-') || archetype.startsWith('parent-');
  const isStudent = archetype.startsWith('student-');

  const [bgTop, bgBot, bgAccent] = rng.pick(STUDIO_BACKDROPS);
  const [skin, skinShadow, blush] = rng.pick(SKIN_PALETTES);
  const hairColor = rng.pick(isSenior && rng.chance(0.45) ? SENIOR_HAIR_COLORS : DARK_HAIR_COLORS);
  const hairHighlight = isSenior ? '#94a3b8' : '#52443a';
  const outfitColor = rng.pick(
    isStudent ? CAMPUS_OUTFIT_COLORS : FORMAL_OUTFIT_COLORS
  );
  const accentColor = rng.pick(TIE_OR_BORDER_COLORS);
  const outfitStyle = rng.int(0, 5);

  const hairStyle = rng.int(0, 6);
  const faceWidth = rng.pick([26.5, 27.5, 28.5] as const);
  const faceHeight = rng.pick([31.5, 32.5, 33.5] as const);
  const eyeRadius = rng.pick([2.7, 3.0, 3.2] as const);
  const browTilt = rng.pick([-1, 0, 1] as const);
  const mouthStyle = rng.int(0, 3);

  const glassesProb = isSenior ? 0.55 : isStudent ? 0.25 : 0.35;
  const glassesStyle = rng.chance(glassesProb) ? rng.int(1, 3) : 0;

  const facialHairStyle =
    !isFemale && !isStudent
      ? rng.chance(isSenior ? 0.55 : 0.45)
        ? rng.int(1, 4)
        : 0
      : !isFemale && isStudent && rng.chance(0.18)
        ? 3
        : 0;

  const showBindi = isFemale && !isStudent && rng.chance(0.55);
  const showEarrings = isFemale && rng.chance(0.75);
  const earringColor = rng.pick(['#f59e0b', '#e2e8f0', '#fb7185', '#14b8a6'] as const);
  const silverTemples = !isFemale && isSenior && rng.chance(0.6);

  // Subtle unique background studio halo placement per person
  const haloX = rng.int(22, 98);
  const haloY = rng.int(18, 52);
  const haloR = rng.int(26, 44);
  const gradId = `bg_${hashString(fullSeed).toString(36)}`;

  const backHairSvg = isFemale ? renderFemaleBackHair(hairStyle, hairColor, hairHighlight) : '';
  const frontHairSvg = isFemale
    ? renderFemaleFrontHair(hairStyle, hairColor, hairHighlight)
    : renderMaleHair(hairStyle, hairColor, hairHighlight, silverTemples);

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" width="120" height="120" role="img">`,
    `<defs><linearGradient id="${gradId}" x1="0" y1="0" x2="0.4" y2="1"><stop offset="0%" stop-color="${bgTop}"/><stop offset="100%" stop-color="${bgBot}"/></linearGradient></defs>`,
    `<rect width="120" height="120" fill="url(#${gradId})"/>`,
    `<circle cx="${haloX}" cy="${haloY}" r="${haloR}" fill="${bgAccent}" opacity="0.38"/>`,
    backHairSvg,
    renderAttire(archetype, outfitStyle, outfitColor, accentColor),
    // Neck + chin shadow
    `<rect x="51" y="77" width="18" height="17" rx="7" fill="${skin}" />`,
    `<path d="M51 82 Q60 88 69 82 L69 86 Q60 91 51 86 Z" fill="${skinShadow}" opacity="0.55" />`,
    // Ears
    `<ellipse cx="${60 - faceWidth}" cy="60" rx="4.2" ry="6.2" fill="${skin}" />`,
    `<ellipse cx="${60 + faceWidth}" cy="60" rx="4.2" ry="6.2" fill="${skin}" />`,
    showEarrings
      ? `<circle cx="${60 - faceWidth - 0.5}" cy="65.5" r="2.2" fill="${earringColor}" /><circle cx="${60 + faceWidth + 0.5}" cy="65.5" r="2.2" fill="${earringColor}" />`
      : '',
    // Head contour
    `<ellipse cx="60" cy="56" rx="${faceWidth}" ry="${faceHeight}" fill="${skin}" />`,
    // Soft cheek warmth
    `<ellipse cx="44" cy="66" rx="5.2" ry="3" fill="${blush}" opacity="0.28" />`,
    `<ellipse cx="76" cy="66" rx="5.2" ry="3" fill="${blush}" opacity="0.28" />`,
    // Eyebrows
    `<path d="M41 ${49 + browTilt} Q48 ${46.5} 54 ${49}" fill="none" stroke="${hairColor}" stroke-width="2.1" stroke-linecap="round" />`,
    `<path d="M66 ${49} Q72 ${46.5} 79 ${49 + browTilt}" fill="none" stroke="${hairColor}" stroke-width="2.1" stroke-linecap="round" />`,
    // Eyes with catchlights
    `<ellipse cx="48" cy="56.5" rx="${eyeRadius + 1.1}" ry="${eyeRadius}" fill="#ffffff" />`,
    `<ellipse cx="72" cy="56.5" rx="${eyeRadius + 1.1}" ry="${eyeRadius}" fill="#ffffff" />`,
    `<circle cx="48.3" cy="56.5" r="${eyeRadius - 0.4}" fill="#1e1b18" />`,
    `<circle cx="72.3" cy="56.5" r="${eyeRadius - 0.4}" fill="#1e1b18" />`,
    `<circle cx="49.2" cy="55.5" r="0.9" fill="#ffffff" />`,
    `<circle cx="73.2" cy="55.5" r="0.9" fill="#ffffff" />`,
    // Subtle nose contour
    `<path d="M60 58 L58.5 66 Q60 68 62.5 66.5" fill="none" stroke="${skinShadow}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" />`,
    // Optional bindi
    showBindi ? `<circle cx="60" cy="48.5" r="1.6" fill="#be123c" />` : '',
    // Facial hair & mouth
    renderFacialHair(facialHairStyle, hairColor),
    renderMouth(mouthStyle, isFemale),
    // Front hair & glasses
    frontHairSvg,
    renderGlasses(glassesStyle),
    `</svg>`,
  ].join('');
}

export function generateUniquePortraitDataUri(
  photoUrl?: string,
  fallbackName?: string,
  roleHint?: string,
  gender?: string
): string {
  const cacheKey = `${photoUrl ?? ''}|${fallbackName ?? ''}|${roleHint ?? ''}|${gender ?? ''}`;
  const cached = DATA_URI_CACHE.get(cacheKey);
  if (cached) return cached;

  const svg = generateUniquePortraitSvg(photoUrl, fallbackName, roleHint, gender);
  const uri = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  DATA_URI_CACHE.set(cacheKey, uri);
  return uri;
}
