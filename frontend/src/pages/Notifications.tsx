import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Avatar } from '../components/Avatar';
import { Icon } from '../components/Icon';
import { InfiniteList } from '../components/InfiniteList';
import { EmptyState } from '../components/States';
import { api, errorMessage } from '../lib/api';
import { useI18n } from '../lib/i18n';
import { useRealtime } from '../lib/realtime';
import { useToast } from '../lib/toast';
import type { NotificationItem, Paginated } from '../lib/types';
import { timeAgo } from '../lib/utils';

interface Pref { kind: string; enabled: boolean }

export function Notifications() {
  const { t } = useI18n();
  const { toast } = useToast();
  const { unread, refreshUnread } = useRealtime();
  const navigate = useNavigate();
  const [prefs, setPrefs] = useState<Pref[]>([]);
  const [reload, setReload] = useState(0);
  const [showPrefs, setShowPrefs] = useState(false);

  useEffect(() => {
    void api.get<{ items: Pref[] }>('/notifications/prefs/list').then((data) => setPrefs(data.items)).catch(() => undefined);
  }, []);

  const fetchInbox = useCallback((cursor: number | null, signal?: AbortSignal) =>
    api.get<Paginated<NotificationItem>>(`/notifications?limit=20${cursor ? `&cursor=${cursor}` : ''}`, signal), []);

  const markAll = async () => {
    try {
      await api.post('/notifications/read');
      await refreshUnread();
      setReload((value) => value + 1);
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
  };

  const togglePref = async (pref: Pref) => {
    const enabled = !pref.enabled;
    setPrefs((list) => list.map((item) => item.kind === pref.kind ? { ...item, enabled } : item));
    try {
      await api.put('/notifications/prefs', { kind: pref.kind, enabled });
    } catch (err) {
      setPrefs((list) => list.map((item) => item.kind === pref.kind ? pref : item));
      toast(errorMessage(err), 'error');
    }
  };

  return (
    <div className="page notifications-page">
      <div className="page-heading">
        <div>
          <h1>{t('notifications')} {unread > 0 && <span className="badge-count badge-count--inline">{unread}</span>}</h1>
          <p className="muted">{unread} {t('unread')}</p>
        </div>
        <div className="row row--gap">
          <button type="button" className="btn btn--ghost btn--sm" onClick={() => setShowPrefs((value) => !value)} aria-expanded={showPrefs}><Icon name="settings" size={16} />{t('prefs')}</button>
          <button type="button" className="btn btn--primary btn--sm" onClick={() => void markAll()} disabled={unread === 0}>{t('markAllRead')}</button>
        </div>
      </div>

      {showPrefs && <div className="card prefs-card">
        <h2 className="section-title">{t('prefs')}</h2>
        <div className="prefs-grid">
          {prefs.map((pref) => (
            <label key={pref.kind} className="checkbox">
              <input type="checkbox" checked={pref.enabled} onChange={() => void togglePref(pref)} />
              {pref.kind.replace('_', ' ')}
            </label>
          ))}
        </div>
      </div>}

      <div className="card notification-list">
        <InfiniteList<NotificationItem> fetchPage={fetchInbox} resetKey={`inbox-${reload}`} keyOf={(item) => item.id}
          renderItem={(item) => <NotificationRow item={item} onOpened={() => void refreshUnread()} />}
          empty={<EmptyState title={t('noNotifications')} icon="bell" />} />
      </div>
      <p className="center-text muted small"><Link to="/settings">{t('prefs')}</Link></p>
    </div>
  );
}

function targetPath(item: NotificationItem): string {
  if (item.target_type === 'user' && item.actor) return `/profile/${item.actor.username}`;
  if (item.target_type === 'post') return `/?post=${item.target_id}`;
  if (item.target_type === 'video') return `/videos/${item.target_id}`;
  if (item.target_type === 'community') return '/communities';
  if (item.target_type === 'story') return '/stories';
  if (item.target_type === 'message') return '/chat';
  return '/notifications';
}

function NotificationRow({ item, onOpened }: { item: NotificationItem; onOpened: () => void }) {
  const { t } = useI18n();
  const navigate = useNavigate();
  const [isRead, setIsRead] = useState(item.is_read);

  const open = () => {
    if (!isRead) {
      setIsRead(true);
      void api.post(`/notifications/${item.id}/read`).catch(() => undefined);
      onOpened();
    }
    navigate(targetPath(item));
  };

  return (
    <button type="button" className={`notification-row ${isRead ? '' : 'notification-row--unread'}`} onClick={open}>
      {item.actor ? <Avatar user={item.actor} size={42} /> : <span className="notification-row__icon"><Icon name="bell" /></span>}
      <span className="notification-row__body">
        <strong>{item.actor?.display_name ?? t('appName')}</strong> {item.body}
        <small className="muted">{timeAgo(item.created_at)}</small>
      </span>
      {!isRead && <span className="unread-dot" aria-label={t('unread')} />}
    </button>
  );
}
