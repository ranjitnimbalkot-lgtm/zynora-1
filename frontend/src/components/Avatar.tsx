import { mediaUrl } from '../lib/api';
import type { UserMini } from '../lib/types';
import { Icon } from './Icon';

interface AvatarProps {
  user?: Pick<UserMini, 'display_name' | 'avatar_url' | 'verified'> | null;
  src?: string | null;
  name?: string;
  size?: number;
  ring?: boolean;
  className?: string;
}

export function Avatar({ user, src, name, size = 40, ring = false, className = '' }: AvatarProps) {
  const url = mediaUrl(src ?? user?.avatar_url);
  const label = (name ?? user?.display_name ?? '?').slice(0, 2).toUpperCase();
  return (
    <span className={`avatar ${ring ? 'avatar--ring' : ''} ${className}`} style={{ width: size, height: size, fontSize: size * 0.36 }} aria-hidden="true">
      {url ? <img src={url} alt="" loading="lazy" /> : <span className="avatar__initials">{label}</span>}
      {user?.verified && <span className="avatar__verified"><Icon name="check" size={10} /></span>}
    </span>
  );
}
