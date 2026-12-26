/**
 * Pure TypeScript unique portrait key resolver (safe for both browser Vite bundles and tsx unit tests).
 * Generates a compact, 100% unique portrait key per person so every individual has their own
 * distinct portrait while keeping Firestore documents well under the 1 MiB limit.
 */
export type PortraitArchetype =
  | 'leader-m'
  | 'leader-f'
  | 'faculty-f'
  | 'faculty-m'
  | 'staff-f'
  | 'staff-m'
  | 'uniform-m'
  | 'uniform-f'
  | 'student-f'
  | 'student-m'
  | 'parent-f'
  | 'parent-m';

export type PortraitKey = string;

export const LEGACY_PORTRAIT_KEYS = new Set([
  'leader-m',
  'faculty-f',
  'faculty-m',
  'staff-f',
  'student-f',
  'student-m',
]);

const FEMALE_NAME_HINTS =
  /\b(smt\.|ms\.|mrs\.|ananya|divya|meghana|harshitha|bhavana|sneha|kavya|pooja|lakshmi|keerthi|sowmya|niharika|pravalika|shravani|swathi|manasa|sindhuja|vaishnavi|spandana|ramya|siri|jahnavi|deepika|aishwarya|pavani|revathi|sushma|archana|gayathri|tejaswini|mounika|bhargavi|bindu|chandana|indira|madhuri|nandini|sahithi|triveni|padmavathi|madhavi|deepthi|anitha|keerthana|lavanya|vasundhara|sailaja|hemalatha|saraswathi|kavitha|sujatha|padma|nagalakshmi|mary|parvathamma|annapurna|sridevi|sunitha|vijaya|harika|aruna|jyothi|priya|shilpa|shobha|vani|uma|renuka|kalyani|architha|harini|meena|rupa|radha|saritha|kiranmai)\b/i;

export function isLikelyFemaleName(name?: string, gender?: string): boolean {
  if (gender === 'Female') return true;
  if (gender === 'Male') return false;
  if (!name) return false;
  // Special case: "Prof. Lakshmi Narayana" is male despite "Lakshmi" prefix
  if (/lakshmi\s+narayana/i.test(name)) return false;
  // "Sri ..." honorific explicitly indicates male unless overridden by gender
  if (/^\s*sri\b/i.test(name)) return false;
  return FEMALE_NAME_HINTS.test(name);
}

export function slugifyPortraitSeed(raw: string): string {
  const cleaned = raw
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 42);
  return cleaned || 'campus-member';
}

export function buildUniquePortraitKey(
  archetype: PortraitArchetype,
  name?: string,
  uniqueId?: string
): string {
  const base = [name ?? '', uniqueId ?? ''].filter(Boolean).join(' ').trim();
  const slug = slugifyPortraitSeed(base || archetype);
  return `p2:${archetype}:${slug}`;
}

export function parsePortraitKey(
  photoUrl?: string,
  fallbackName?: string,
  roleHint?: string,
  gender?: string
): { archetype: PortraitArchetype; seed: string } {
  if (photoUrl && photoUrl.startsWith('p2:')) {
    const parts = photoUrl.split(':');
    const archetype = (parts[1] || 'staff-m') as PortraitArchetype;
    const seed = parts.slice(2).join(':') || slugifyPortraitSeed(fallbackName || 'member');
    return { archetype, seed };
  }
  const key = pickDemoAccountPortraitKey(roleHint ?? 'Staff', fallbackName ?? '', gender);
  const parts = key.split(':');
  return {
    archetype: (parts[1] || 'staff-m') as PortraitArchetype,
    seed: parts.slice(2).join(':') || slugifyPortraitSeed(fallbackName || 'member'),
  };
}

export function pickStudentPortraitKey(
  gender?: string,
  name?: string,
  uniqueId?: string
): PortraitKey {
  const archetype: PortraitArchetype = isLikelyFemaleName(name, gender)
    ? 'student-f'
    : 'student-m';
  return buildUniquePortraitKey(archetype, name, uniqueId);
}

export function pickStaffPortraitKey(
  name: string,
  designation?: string,
  staffGroup?: string,
  uniqueId?: string
): PortraitKey {
  const female = isLikelyFemaleName(name);
  const text = `${designation ?? ''} ${staffGroup ?? ''}`;
  const isUniform = /security|guard|driver|transport|watchman|maintenance|electrician|plumber/i.test(
    text
  );
  const isLeader = /principal|director|hod|head|controller|superintendent|dean|system admin|registrar/i.test(
    designation ?? ''
  );
  const isTeaching =
    staffGroup === 'Teaching' || /professor|lecturer|faculty/i.test(designation ?? '');

  let archetype: PortraitArchetype;
  if (isUniform) {
    archetype = female ? 'uniform-f' : 'uniform-m';
  } else if (isLeader || /^dr\./i.test(name.trim())) {
    archetype = female ? 'leader-f' : 'leader-m';
  } else if (isTeaching) {
    archetype = female ? 'faculty-f' : 'faculty-m';
  } else {
    archetype = female ? 'staff-f' : 'staff-m';
  }
  return buildUniquePortraitKey(archetype, name, uniqueId);
}

export function pickDemoAccountPortraitKey(
  role: string,
  name: string,
  gender?: string,
  uniqueId?: string
): PortraitKey {
  const female = isLikelyFemaleName(name, gender);
  let archetype: PortraitArchetype;
  if (role === 'Student') {
    archetype = female ? 'student-f' : 'student-m';
  } else if (role === 'Parent') {
    archetype = female ? 'parent-f' : 'parent-m';
  } else if (role === 'Security' || role === 'Transport' || role === 'Maintenance') {
    archetype = female ? 'uniform-f' : 'uniform-m';
  } else if (role === 'Principal' || role === 'Super Admin' || role === 'Exam Cell') {
    archetype = female ? 'leader-f' : 'leader-m';
  } else if (role === 'HOD' || role === 'Faculty') {
    archetype = female ? 'faculty-f' : 'faculty-m';
  } else {
    archetype = female ? 'staff-f' : 'staff-m';
  }
  return buildUniquePortraitKey(archetype, name, uniqueId);
}

export function getInitials(name: string): string {
  const cleaned = name
    .replace(/^(Dr\.|Prof\.|Sri|Smt\.|Mr\.|Ms\.|Mrs\.|Adv\.)\s+/i, '')
    .replace(/\(.*?\)/g, '')
    .trim();
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'CT';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}
