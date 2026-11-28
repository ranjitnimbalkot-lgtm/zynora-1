import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useParams } from 'react-router-dom';
import { Avatar } from '../components/Avatar';
import { Icon } from '../components/Icon';
import { InfiniteList } from '../components/InfiniteList';
import { Modal } from '../components/Modal';
import { PostCard } from '../components/PostCard';
import { EmptyState, ErrorState, Spinner } from '../components/States';
import { ReportModal } from '../components/ReportModal';
import { UserListItem } from '../components/UserListItem';
import { VideoCard } from '../components/VideoCard';
import { api, errorMessage, mediaUrl } from '../lib/api';
import { useAuth } from '../lib/auth';
import { languageOptions, useI18n, type Language } from '../lib/i18n';
import { useToast } from '../lib/toast';
import { useTheme, type Theme } from '../lib/theme';
import type { Paginated, Post, UserPublic, Video } from '../lib/types';
import { formatNumber } from '../lib/utils';
import { FormField } from '../components/FormField';

type Tab = 'posts' | 'shorts' | 'videos';

export function Profile() {
  const { username = '' } = useParams();
  const { t } = useI18n();
  const { user, refreshUser } = useAuth();
  const { setLang } = useI18n();
  const { setTheme } = useTheme();
  const { toast } = useToast();
  const [profile, setProfile] = useState<UserPublic | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [tab, setTab] = useState<Tab>('posts');
  const [listKey, setListKey] = useState(0);
  const [editOpen, setEditOpen] = useState(false);
  const [listModal, setListModal] = useState<'followers' | 'following' | null>(null);
  const [reportOpen, setReportOpen] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const [muted, setMuted] = useState(false);
  const [subscribed, setSubscribed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({ display_name: '', bio: '', username: '', is_private: false, show_story_viewers: true, language: 'en', theme: 'dark' });

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const data = await api.get<UserPublic>(`/users/${encodeURIComponent(username)}`);
      setProfile(data);
      setForm({
        display_name: data.display_name, bio: data.bio ?? '', username: data.username,
        is_private: data.is_private, show_story_viewers: (data as UserPublic & { show_story_viewers?: boolean }).show_story_viewers ?? true,
        language: (data as UserPublic & { language?: string }).language ?? 'en',
        theme: (data as UserPublic & { theme?: string }).theme ?? 'dark',
      });
    } catch (err) {
      setLoadError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [username]);

  useEffect(() => { void load(); }, [load]);

  useEffect(() => {
    if (!user) return;
    void api.get<UserPublic[]>('/users/me/blocks').then((list) => setBlocked(list.some((item) => item.id === profile?.id))).catch(() => undefined);
  }, [user, profile?.id]);

  const act = async (action: 'follow' | 'block' | 'mute' | 'subscribe') => {
    if (!profile) return;
    const active = action === 'follow' ? profile.is_following : action === 'block' ? blocked : action === 'mute' ? muted : subscribed;
    if (action === 'block' && !active && !window.confirm(`${t('block')} @${profile.username}?`)) return;
    setBusy(true);
    try {
      const verb = active ? 'delete' : 'post';
      const data = await api[verb]<Record<string, boolean | number>>(`/users/${profile.id}/${action}`);
      if (action === 'follow') setProfile({ ...profile, is_following: !!data.following, followers_count: Number(data.followers_count ?? profile.followers_count) });
      if (action === 'block') setBlocked(!!data.blocked);
      if (action === 'mute') setMuted(!!data.muted);
      if (action === 'subscribe') setSubscribed(!!data.subscribed);
    } catch (err) {
      toast(errorMessage(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  const saveProfile = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    try {
      await api.patch('/auth/me', {
        display_name: form.display_name, bio: form.bio, username: form.username,
        is_private: form.is_private, show_story_viewers: form.show_story_viewers,
        language: form.language, theme: form.theme,
      });
      setLang(form.language as Language);
      setTheme(form.theme as Theme);
      await refreshUser();
      setEditOpen(false);
      await load();
      toast(t('save'), 'success');
    } catch (err) {
      toast(errorMessage(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  const uploadImage = async (file: File, kind: 'avatar' | 'cover') => {
    const form = new FormData();
    form.append('file', file);
    try {
      await api.upload(`/users/me/${kind}`, form);
      await refreshUser();
      await load();
      toast(t('save'), 'success');
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
  };

  const fetchPosts = useCallback((cursor: number | null, signal?: AbortSignal) =>
    api.get<Paginated<Post>>(`/users/${profile?.id}/posts?limit=20${cursor ? `&cursor=${cursor}` : ''}`, signal), [profile?.id]);
  const fetchVideos = useCallback((cursor: number | null, signal?: AbortSignal) =>
    api.get<Paginated<Video>>(`/users/${profile?.id}/videos?kind=${tab === 'shorts' ? 'short' : 'long'}&limit=20${cursor ? `&cursor=${cursor}` : ''}`, signal), [profile?.id, tab]);
  const fetchFollowers = useCallback((cursor: number | null, signal?: AbortSignal) =>
    api.get<Paginated<UserPublic>>(`/users/${profile?.id}/${listModal}?limit=20${cursor ? `&cursor=${cursor}` : ''}`, signal), [profile?.id, listModal]);

  if (loading) return <Spinner />;
  if (loadError || !profile) return <div className="page"><ErrorState message={loadError || t('noResults')} onRetry={() => void load()} /></div>;
  const isMe = profile.is_me || profile.id === user?.id;

  return (
    <div className="page">
      <div className="card profile-header">
        <div className="profile-cover" style={profile.cover_url ? { backgroundImage: `url(${mediaUrl(profile.cover_url)})` } : undefined}>
          {isMe && <label className="btn btn--ghost btn--sm profile-cover__upload"><Icon name="image" size={15} />{t('uploadCover')}
            <input type="file" accept="image/*" hidden onChange={(event) => { const file = event.target.files?.[0]; if (file) void uploadImage(file, 'cover'); }} />
          </label>}
        </div>
        <div className="profile-header__body">
          <div className="profile-header__avatar">
            <Avatar user={profile} size={104} />
            {isMe && <label className="btn btn--ghost btn--sm profile-header__avatar-edit" title={t('uploadAvatar')}>
              <Icon name="edit" size={14} />
              <input type="file" accept="image/*" hidden onChange={(event) => { const file = event.target.files?.[0]; if (file) void uploadImage(file, 'avatar'); }} />
            </label>}
          </div>
          <div className="profile-header__info">
            <h1>{profile.display_name} {profile.verified && <span className="verified" title={t('verified')}><Icon name="check" size={13} /></span>}</h1>
            <span className="muted">@{profile.username} {profile.is_private && `· ${t('private')}`}</span>
            {profile.bio && <p>{profile.bio}</p>}
            <div className="profile-stats">
              <button type="button" onClick={() => setListModal('followers')}><strong>{formatNumber(profile.followers_count)}</strong> {t('followersCount')}</button>
              <button type="button" onClick={() => setListModal('following')}><strong>{formatNumber(profile.following_count)}</strong> {t('followingCount')}</button>
              <span><strong>{formatNumber(profile.posts_count)}</strong> {t('postsCount')}</span>
            </div>
          </div>
          <div className="profile-header__actions">
            {isMe ? (
              <button type="button" className="btn btn--ghost" onClick={() => setEditOpen(true)}><Icon name="edit" size={16} />{t('editProfile')}</button>
            ) : (
              <>
                <button type="button" className={`btn ${profile.is_following ? 'btn--ghost' : 'btn--primary'}`}
                  onClick={() => void act('follow')} disabled={busy} aria-pressed={profile.is_following}>
                  {profile.is_following ? t('following') : t('follow')}
                </button>
                <button type="button" className="btn btn--ghost" onClick={() => void act('subscribe')} disabled={busy} aria-pressed={subscribed}>
                  {subscribed ? t('subscribed') : t('subscribe')}
                </button>
                <button type="button" className="btn btn--ghost" onClick={() => void act('mute')} disabled={busy} aria-pressed={muted}>{muted ? t('unmute') : t('mute')}</button>
                <button type="button" className="btn btn--ghost danger" onClick={() => void act('block')} disabled={busy}>{blocked ? t('unblock') : t('block')}</button>
                <button type="button" className="btn btn--ghost" onClick={() => setReportOpen(true)} aria-label={t('report')}><Icon name="flag" size={16} /></button>
              </>
            )}
          </div>
        </div>
      </div>

      <div className="tabs" role="tablist">
        {(['posts', 'shorts', 'videos'] as Tab[]).map((item) => (
          <button type="button" key={item} role="tab" aria-selected={tab === item} className={tab === item ? 'is-active' : ''}
            onClick={() => { setTab(item); setListKey((value) => value + 1); }}>{t(item)}</button>
        ))}
      </div>

      {tab === 'posts' && <InfiniteList<Post> fetchPage={fetchPosts} resetKey={`posts-${profile.id}-${listKey}`} keyOf={(post) => post.id}
        renderItem={(post) => <PostCard post={post} onDeleted={() => setListKey((value) => value + 1)} />}
        empty={<EmptyState title={t('noPosts')} />} />}
      {tab !== 'posts' && <div className="video-grid"><InfiniteList<Video> fetchPage={fetchVideos} resetKey={`${tab}-${profile.id}-${listKey}`} keyOf={(video) => video.id}
        renderItem={(video) => <VideoCard video={video} />} empty={<EmptyState title={t('noVideos')} icon="video" />} /></div>}

      <Modal open={editOpen} onClose={() => setEditOpen(false)} title={t('editProfile')}>
        <form className="stack" onSubmit={(event) => void saveProfile(event)}>
          <FormField name="profile-display" label={t('displayName')} value={form.display_name} onChange={(event) => setForm({ ...form, display_name: event.target.value })} />
          <FormField name="profile-username" label={t('username')} value={form.username} onChange={(event) => setForm({ ...form, username: event.target.value })} />
          <FormField name="profile-bio" label={t('bio')} multiline value={form.bio} onChange={(event) => setForm({ ...form, bio: event.target.value })} />
          <label className="checkbox"><input type="checkbox" checked={form.is_private} onChange={(event) => setForm({ ...form, is_private: event.target.checked })} />{t('private')}</label>
          <label className="checkbox"><input type="checkbox" checked={form.show_story_viewers} onChange={(event) => setForm({ ...form, show_story_viewers: event.target.checked })} />{t('showStoryViewers')}</label>
          <div className="form-field"><label htmlFor="profile-language">{t('language')}</label>
            <select id="profile-language" value={form.language} onChange={(event) => setForm({ ...form, language: event.target.value })}>
              {languageOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
            </select>
          </div>
          <div className="form-field"><label htmlFor="profile-theme">{t('theme')}</label>
            <select id="profile-theme" value={form.theme} onChange={(event) => setForm({ ...form, theme: event.target.value })}>
              <option value="dark">{t('dark')}</option><option value="light">{t('light')}</option>
            </select>
          </div>
          <div className="row row--end">
            <button type="button" className="btn btn--ghost" onClick={() => setEditOpen(false)}>{t('cancel')}</button>
            <button type="submit" className="btn btn--primary" disabled={busy}>{t('save')}</button>
          </div>
        </form>
      </Modal>

      <Modal open={listModal !== null} onClose={() => setListModal(null)} title={listModal === 'followers' ? t('followersCount') : t('followingCount')}>
        <InfiniteList<UserPublic> fetchPage={fetchFollowers} resetKey={`${listModal}-${profile.id}`} keyOf={(item) => item.id}
          renderItem={(item) => <UserListItem user={item} />} empty={<EmptyState title={t('noResults')} />} />
      </Modal>

      <ReportModal open={reportOpen} onClose={() => setReportOpen(false)} targetType="user" targetId={profile.id} />
    </div>
  );
}
