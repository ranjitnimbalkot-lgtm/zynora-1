import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { api, errorMessage } from '../lib/api';
import { useI18n } from '../lib/i18n';
import { useToast } from '../lib/toast';
import type { UserPublic } from '../lib/types';
import { Avatar } from './Avatar';

interface Props {
  user: UserPublic;
  action?: ReactNode;
  showFollow?: boolean;
  compact?: boolean;
}

export function UserListItem({ user, action, showFollow = true, compact = false }: Props) {
  const { t } = useI18n();
  const { toast } = useToast();
  const [following, setFollowing] = useState(user.is_following);
  const [busy, setBusy] = useState(false);

  const toggleFollow = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await api[following ? 'delete' : 'post'](`/users/${user.id}/follow`);
      setFollowing(!following);
    } catch (err) {
      toast(errorMessage(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={`user-row ${compact ? 'user-row--compact' : ''}`}>
      <Link to={`/profile/${user.username}`} className="user-row__main">
        <Avatar user={user} size={compact ? 36 : 44} />
        <span className="user-row__info">
          <strong>{user.display_name}</strong>
          <small>@{user.username}{user.is_private && ` · ${t('private')}`}</small>
          {!compact && user.bio && <span className="user-row__bio">{user.bio}</span>}
          {!compact && <span className="muted small">{user.followers_count} {t('followersCount')}</span>}
        </span>
      </Link>
      {action ?? (showFollow && !user.is_me && (
        <button type="button" className={`btn btn--sm ${following ? 'btn--ghost' : 'btn--primary'}`}
          onClick={() => void toggleFollow()} disabled={busy} aria-pressed={following}>
          {following ? t('following') : t('follow')}
        </button>
      ))}
    </div>
  );
}
