// src/components/Avatar.jsx
//
// A person's photo, or their initials on a color picked from their name.
// People are circles, units and schools rounded squares. Rules and sizes:
// docs/UX_GUIDELINES.md ("Avatars"). Styles: .cc-avatar in src/index.css.

import React, { useState } from 'react';
import { UserRound } from 'lucide-react';
import { avatarColor } from '../lib/avatarColor';
import { getInitials, getUnitInitials } from '../utils/getInitials';

/**
 * @param {24|32|40|64} size
 * @param {'person'|'unit'} shape
 * @param {string} alt     only when the name isn't written next to the avatar
 * @param {string} status  a color: shows the status dot
 * @param {string} statusLabel  what the dot means, for screen readers and hover
 */
export default function Avatar({
  name, src, size = 40, shape = 'person', alt = '', status, statusLabel, className = '',
}) {
  // The address that failed, so a new photo gets its own try.
  const [failedSrc, setFailedSrc] = useState(null);
  const showPhoto = !!src && src !== failedSrc;
  const initials = shape === 'unit' ? getUnitInitials(name) : getInitials(name);
  const { bg, fg } = avatarColor(name);

  return (
    <span className={`cc-avatar cc-avatar--${shape} ${className}`} style={{ '--avatar': `${size}px` }}>
      {showPhoto ? (
        <img src={src} alt={alt} width={size} height={size} className="cc-avatar__face" onError={() => setFailedSrc(src)} />
      ) : (
        <span
          className={`cc-avatar__face ${initials ? '' : 'cc-avatar__face--blank'}`}
          style={initials ? { background: bg, color: fg } : undefined}
          role={alt ? 'img' : undefined}
          aria-label={alt || undefined}
          aria-hidden={alt ? undefined : true}
        >
          {initials || <UserRound size={Math.round(size / 2)} />}
        </span>
      )}
      {status && (
        <span className="cc-avatar__status" style={{ background: status }} title={statusLabel}>
          {statusLabel && <span className="sr-only">{statusLabel}</span>}
        </span>
      )}
    </span>
  );
}

/** Overlapping avatars; past `max` people the rest become "+n". */
export function AvatarStack({ people, size = 24, max = 4, className = '' }) {
  if (!people.length) return null;
  const extra = people.length - max;
  return (
    <span className={`cc-avatar-stack ${className}`} style={{ '--avatar': `${size}px` }} aria-hidden="true">
      {people.slice(0, max).map(p => <Avatar key={p.id} name={p.name} src={p.src} size={size} />)}
      {extra > 0 && (
        <span className="cc-avatar cc-avatar--person">
          <span className="cc-avatar__face cc-avatar__face--blank">+{extra}</span>
        </span>
      )}
    </span>
  );
}
