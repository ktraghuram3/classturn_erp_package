import React, { useState } from 'react';
import { getInitials } from '../utils/avatarResolver';
import { generateUniquePortraitDataUri } from '../utils/uniquePortraitSvg';

export function resolvePortraitSrc(
  photoUrl?: string,
  fallbackName?: string,
  roleHint?: string,
  gender?: string
): string {
  // Respect any explicitly uploaded/external image URL (http(s), custom data image, or local file path)
  if (photoUrl && /^(https?:|data:|\/)/i.test(photoUrl)) {
    return photoUrl;
  }
  // Generate a 100% unique deterministic studio portrait for each individual person
  return generateUniquePortraitDataUri(photoUrl, fallbackName, roleHint, gender);
}

interface PersonAvatarProps {
  name: string;
  photoUrl?: string;
  roleHint?: string;
  gender?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<PersonAvatarProps['size']>, string> = {
  xs: 'w-7 h-7 text-[10px]',
  sm: 'w-9 h-9 text-xs',
  md: 'w-11 h-11 text-sm',
  lg: 'w-14 h-14 text-base',
  xl: 'w-20 h-20 text-lg',
};

export const PersonAvatar: React.FC<PersonAvatarProps> = ({
  name,
  photoUrl,
  roleHint,
  gender,
  size = 'sm',
  className = '',
}) => {
  const [failed, setFailed] = useState(false);
  const src = resolvePortraitSrc(photoUrl, name, roleHint, gender);

  if (failed || !src) {
    return (
      <div
        aria-label={name}
        className={`${SIZE_CLASSES[size]} rounded-full bg-teal-50 border border-teal-200 text-teal-800 font-semibold flex items-center justify-center shrink-0 select-none ${className}`}
      >
        {getInitials(name)}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={name}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`${SIZE_CLASSES[size]} rounded-full object-cover object-top border border-slate-200 bg-slate-100 shrink-0 ${className}`}
    />
  );
};
