import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Avatar } from '../components/Avatar';
import { Icon } from '../components/Icon';
import { InfiniteList } from '../components/InfiniteList';
import { EmptyState, ErrorState, Spinner } from '../components/States';
import { api, errorMessage, mediaUrl } from '../lib/api';
import { useI18n } from '../lib/i18n';
import { useToast } from '../lib/toast';
import type { AdminStats, AuditItem, Paginated, Post, ReportItem, UserPublic, Video } from '../lib/types';
import { timeAgo } from '../lib/utils';

type Tab = 'stats' | 'users' | 'posts' | 'videos' | 'reports' | 'communities' | 'audit';

interface AdminUser extends UserPublic {
  email: string;
  is_suspended: boolean;
  is_active: boolean;
  is_admin: boolean;
  is_deleted: boolean;
}
interface AdminPost extends Post { is_hidden: boolean }
interface AdminVideo extends Video { is_hidden: boolean }
interface AdminCommunity { id: number; slug: string; name: string; member_count: number; is_hidden: boolean; is_private: boolean }

export function Admin() {
  const { t } = useI18n();
  const { toast } = useToast();
  const [tab, setTab] = useState<Tab>('stats');
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [statsError, setStatsError] = useState('');
  const [reload, setReload] = useState(0);
  const [query, setQuery] = useState('');
  const [reportStatus, setReportStatus] = useState('open');

  const loadStats = useCallback(async () => {
    setStatsError('');
    try { setStats(await api.get<AdminStats>('/admin/stats')); }
    catch (err) { setStatsError(errorMessage(err)); }
  }, []);
  useEffect(() => { void loadStats(); }, [loadStats, reload]);

  const act = async (action: () => Promise<unknown>, success?: string) => {
    try {
      await action();
      setReload((value) => value + 1);
      if (success) toast(success, 'success');
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
  };

  const fetchUsers = useCallback((cursor: number | null, signal?: AbortSignal) =>
    api.get<Paginated<AdminUser>>(`/admin/users?limit=20${query ? `&q=${encodeURIComponent(query)}` : ''}${cursor ? `&cursor=${cursor}` : ''}`, signal), [query]);
  const fetchPosts = useCallback((cursor: number | null, signal?: AbortSignal) =>
    api.get<Paginated<AdminPost>>(`/admin/posts?limit=20${cursor ? `&cursor=${cursor}` : ''}`, signal), []);
  const fetchVideos = useCallback((cursor: number | null, signal?: AbortSignal) =>
    api.get<Paginated<AdminVideo>>(`/admin/videos?limit=20${cursor ? `&cursor=${cursor}` : ''}`, signal), []);
  const fetchReports = useCallback((cursor: number | null, signal?: AbortSignal) =>
    api.get<Paginated<ReportItem>>(`/admin/reports?status=${reportStatus}&limit=20${cursor ? `&cursor=${cursor}` : ''}`, signal), [reportStatus]);
  const fetchCommunities = useCallback((cursor: number | null, signal?: AbortSignal) =>
    api.get<Paginated<AdminCommunity>>(`/admin/communities?limit=20${cursor ? `&cursor=${cursor}` : ''}`, signal), []);
  const fetchAudit = useCallback((cursor: number | null, signal?: AbortSignal) =>
    api.get<Paginated<AuditItem>>(`/admin/audit-logs?limit=30${cursor ? `&cursor=${cursor}` : ''}`, signal), []);

  const tabs: { id: Tab; label: string; icon: string }[] = [
    { id: 'stats', label: t('stats'), icon: 'grid' },
    { id: 'users', label: t('users'), icon: 'users' },
    { id: 'posts', label: t('posts'), icon: 'post' },
    { id: 'videos', label: t('videos'), icon: 'video' },
    { id: 'reports', label: t('reports'), icon: 'flag' },
    { id: 'communities', label: t('communities'), icon: 'globe' },
    { id: 'audit', label: t('auditLogs'), icon: 'clock' },
  ];

  return (
    <div className="page admin-page">
      <div className="page-heading"><div><h1><Icon name="shield" size={24} /> {t('admin')}</h1><p className="muted">{t('moderation')}</p></div></div>
      <div className="admin-tabs" role="tablist">
        {tabs.map((item) => <button type="button" key={item.id} role="tab" aria-selected={tab === item.id}
          className={tab === item.id ? 'is-active' : ''} onClick={() => setTab(item.id)}>
          <Icon name={item.icon} size={16} />{item.label}
        </button>)}
      </div>

      {tab === 'stats' && (statsError ? <ErrorState message={statsError} onRetry={() => void loadStats()} />
        : !stats ? <Spinner /> : (
          <div className="stats-grid">
            {([
              ['users', stats.users], ['activeUsers', stats.active_users], ['posts', stats.posts],
              ['videos', stats.videos], ['comments', stats.comments], ['communities', stats.communities],
              ['stories', stats.stories], ['openReports', stats.open_reports], ['newUsers', stats.new_users_7d],
            ] as [string, number][]).map(([label, value]) => (
              <div className="card stat-card" key={label}><span className="muted small">{t(label)}</span><strong>{value}</strong></div>
            ))}
          </div>
        ))}

      {tab === 'users' && <>
        <form className="row admin-search" onSubmit={(event) => { event.preventDefault(); setReload((value) => value + 1); }}>
          <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder={t('searchPlaceholder')} aria-label={t('search')} />
          <button type="submit" className="btn btn--ghost btn--sm">{t('search')}</button>
        </form>
        <div className="card admin-list">
          <InfiniteList<AdminUser> fetchPage={fetchUsers} resetKey={`users-${query}-${reload}`} keyOf={(item) => item.id}
            renderItem={(item) => (
              <div className="admin-row">
                <Avatar user={item} size={40} />
                <div className="admin-row__info">
                  <Link to={`/profile/${item.username}`}><strong>{item.display_name}</strong></Link>
                  <small className="muted">@{item.username} · {item.email}</small>
                  <div className="row row--gap">
                    {item.is_admin && <span className="chip">{t('admin')}</span>}
                    {item.is_suspended && <span className="chip chip--danger">{t('suspend')}</span>}
                    {!item.is_active && <span className="chip">{t('deactivate')}</span>}
                  </div>
                </div>
                <div className="row row--gap">
                  <button type="button" className="btn btn--ghost btn--sm" onClick={() => void act(() => api.post(item.is_suspended ? `/admin/users/${item.id}/restore` : `/admin/users/${item.id}/suspend`, { reason: 'Admin decision' }))}>
                    {item.is_suspended ? t('restore') : t('suspend')}
                  </button>
                  <button type="button" className="btn btn--ghost btn--sm" onClick={() => void act(() => api.put(`/admin/users/${item.id}/role`, { is_admin: !item.is_admin }))}>
                    {item.is_admin ? t('removeAdmin') : t('makeAdmin')}
                  </button>
                </div>
              </div>
            )}
            empty={<EmptyState title={t('noResults')} icon="users" />} />
        </div>
      </>}

      {tab === 'posts' && <div className="card admin-list"><InfiniteList<AdminPost> fetchPage={fetchPosts} resetKey={`posts-${reload}`} keyOf={(item) => item.id}
        renderItem={(item) => (
          <div className="admin-row">
            <div className="admin-row__info">
              <strong>{item.author?.display_name}</strong>
              <p>{item.body || '[media]'}</p>
              <small className="muted">{item.is_hidden ? t('hide') : t('public')} · {timeAgo(item.created_at)}</small>
            </div>
            <button type="button" className="btn btn--ghost btn--sm" onClick={() => void act(() => api.post(`/admin/posts/${item.id}/visibility`, { hidden: !item.is_hidden }))}>
              {item.is_hidden ? t('unhide') : t('hide')}
            </button>
          </div>
        )} empty={<EmptyState title={t('noResults')} icon="post" />} /></div>}

      {tab === 'videos' && <div className="card admin-list"><InfiniteList<AdminVideo> fetchPage={fetchVideos} resetKey={`videos-${reload}`} keyOf={(item) => item.id}
        renderItem={(item) => (
          <div className="admin-row">
            {item.thumbnail && <img className="admin-row__thumb" src={mediaUrl(item.thumbnail.url)} alt="" />}
            <div className="admin-row__info">
              <Link to={`/videos/${item.id}`}><strong>{item.title || t('watchVideo')}</strong></Link>
              <small className="muted">@{item.creator?.username} · {item.category} · {item.views} {t('views')}</small>
            </div>
            <button type="button" className="btn btn--ghost btn--sm" onClick={() => void act(() => api.post(`/admin/videos/${item.id}/visibility`, { hidden: !item.is_hidden }))}>
              {item.is_hidden ? t('unhide') : t('hide')}
            </button>
          </div>
        )} empty={<EmptyState title={t('noResults')} icon="video" />} /></div>}

      {tab === 'reports' && <>
        <div className="tabs" role="tablist">
          {['open', 'reviewed', 'resolved', 'dismissed', 'all'].map((status) => <button type="button" key={status} role="tab"
            aria-selected={reportStatus === status} className={reportStatus === status ? 'is-active' : ''} onClick={() => setReportStatus(status)}>{t(status) === status ? status : t(status)}</button>)}
        </div>
        <div className="card admin-list"><InfiniteList<ReportItem> fetchPage={fetchReports} resetKey={`reports-${reportStatus}-${reload}`} keyOf={(item) => item.id}
          renderItem={(item) => (
            <div className="admin-row">
              <div className="admin-row__info">
                <strong>{item.target_type} #{item.target_id} · {item.reason}</strong>
                <p>{item.details}</p>
                <small className="muted">{item.status} · {timeAgo(item.created_at)}</small>
              </div>
              <div className="row row--gap">
                {['reviewed', 'resolved', 'dismissed'].map((status) => <button type="button" key={status} className="btn btn--ghost btn--sm"
                  onClick={() => void act(() => api.patch(`/admin/reports/${item.id}`, { status, reason: 'Reviewed by admin' }))}>{t(status)}</button>)}
              </div>
            </div>
          )} empty={<EmptyState title={t('noResults')} icon="flag" />} /></div>
      </>}

      {tab === 'communities' && <div className="card admin-list"><InfiniteList<AdminCommunity> fetchPage={fetchCommunities} resetKey={`communities-${reload}`} keyOf={(item) => item.id}
        renderItem={(item) => (
          <div className="admin-row">
            <div className="admin-row__info">
              <Link to={`/communities/${item.slug}`}><strong>{item.name}</strong></Link>
              <small className="muted">@{item.slug} · {item.member_count} {t('members').toLowerCase()}</small>
            </div>
            <button type="button" className="btn btn--ghost btn--sm" onClick={() => void act(() => api.post(`/admin/communities/${item.id}/visibility`, { hidden: !item.is_hidden }))}>
              {item.is_hidden ? t('unhide') : t('hide')}
            </button>
          </div>
        )} empty={<EmptyState title={t('noResults')} icon="globe" />} /></div>}

      {tab === 'audit' && <div className="card admin-list"><InfiniteList<AuditItem> fetchPage={fetchAudit} resetKey={`audit-${reload}`} keyOf={(item) => item.id}
        renderItem={(item) => (
          <div className="admin-row">
            <div className="admin-row__info">
              <strong>{item.action}</strong>
              <small className="muted">{item.target_type} #{item.target_id} · {item.details} · {timeAgo(item.created_at)}</small>
            </div>
            <span className="muted small">#{item.actor_id}</span>
          </div>
        )} empty={<EmptyState title={t('noResults')} icon="clock" />} /></div>}
    </div>
  );
}
