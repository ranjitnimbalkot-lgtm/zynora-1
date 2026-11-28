import { Link } from 'react-router-dom';
import { Avatar } from './Avatar';
import type { UserMini } from '../lib/types';

export function StoryRing({ user, viewed, size = 62, onClick }:
  { user: UserMini | null; viewed?: boolean; size?: number; onClick?: () => void }) {
  if (!user) return null;
  const inner = (
    <>
      <Avatar user={user} size={size - 8} />
      <span className="story-ring__label">{user.display_name.split(' ')[0]}</span>
    </>
  );
  const className = `story-ring ${viewed ? 'story-ring--viewed' : ''}`;
  return onClick
    ? <button type="button" className={className} onClick={onClick}>{inner}</button>
    : <Link to="/stories" className={className}>{inner}</Link>;
}
