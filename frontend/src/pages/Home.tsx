import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Avatar } from '../components/Avatar';
import { Icon } from '../components/Icon';
import { InfiniteList } from '../components/InfiniteList';
import { UserListItem } from '../components/UserListItem';
import { PostCard } from '../components/PostCard';
import { StoryRing } from '../components/StoryRing';
import { EmptyState } from '../components/States';
import { api, errorMessage, mediaUrl } from '../lib/api';
import { useAuth } from '../lib/auth';
import { useI18n } from '../lib/i18n';
import { useToast } from '../lib/toast';
import type { Paginated, Post, StoryGroup, UserPublic } from '../lib/types';

interface UploadedMedia { id: number; kind: string; url: string; mime_type: string }

export function Home() {
  const { t } = useI18n();
  const { user } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [scope, setScope] = useState<'all' | 'following'>('all');
  const [feedKey, setFeedKey] = useState(0);
  const [body, setBody] = useState('');
  const [visibility, setVisibility] = useState<'public' | 'followers'>('public');
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const [groups, setGroups] = useState<StoryGroup[]>([]);
  const [suggested, setSuggested] = useState<UserPublic[]>([]);
  const [sharedPost, setSharedPost] = useState<Post | null>(null);

  const sharedId = params.get('post');
  useEffect(() => {
    if (sharedId) void api.get<Post>(`/posts/${sharedId}`).then(setSharedPost).catch(() => undefined);
    void api.get<{ items: StoryGroup[] }>('/stories?limit=12').then((data) => setGroups(data.items)).catch(() => undefined);
    void api.get<UserPublic[]>('/users/suggested').then(setSuggested).catch(() => undefined);
  }, [sharedId]);

  const fetchFeed = useCallback(async (cursor: number | null, signal?: AbortSignal): Promise<Paginated<Post>> =>
    api.get<Paginated<Post>>(`/posts?scope=${scope}&limit=20${cursor ? `&cursor=${cursor}` : ''}`, signal), [scope]);

  const publish = async (event: FormEvent) => {
    event.preventDefault();
    if (!body.trim() && files.length === 0) return;
    setBusy(true);
    try {
      let mediaIds: number[] = [];
      if (files.length) {
        const form = new FormData();
        files.forEach((file) => form.append('files', file));
        const uploaded = await api.upload<{ items: UploadedMedia[] }>('/posts/upload', form);
        mediaIds = uploaded.items.map((item) => item.id);
      }
      await api.post<Post>('/posts', { body, visibility, media_ids: mediaIds });
      setBody('');
      setFiles([]);
      setFeedKey((value) => value + 1);
      toast(t('createPost'), 'success');
    } catch (err) {
      toast(errorMessage(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="page home-page">
      <div className="page-grid">
        <div className="page-grid__main">
          <section className="story-tray" aria-label={t('stories')}>
            {groups.length > 0 ? groups.slice(0, 12).map((group) => (
              <StoryRing key={group.user?.id ?? 0} user={group.user} viewed={!group.has_unviewed}
                onClick={() => navigate(`/stories?user=${group.user?.id ?? ''}`)} />
            )) : <button type="button" className="story-ring story-ring--add" onClick={() => navigate('/stories')}>
              <span className="story-ring__plus"><Icon name="plus" size={24} /></span>
              <span className="story-ring__label">{t('addStory')}</span>
            </button>}
          </section>

          {user && (
            <form className="card composer" onSubmit={(event) => void publish(event)}>
              <div className="composer__top">
                <Avatar user={user} size={42} />
                <textarea value={body} onChange={(event) => setBody(event.target.value)} rows={body ? 3 : 1}
                  placeholder={t('writeSomething')} aria-label={t('writeSomething')} />
              </div>
              {files.length > 0 && (
                <div className="composer__previews">
                  {files.map((file, index) => (
                    <div key={`${file.name}-${index}`} className="composer__preview">
                      {file.type.startsWith('video') ? <video src={mediaUrl(URL.createObjectURL(file))} muted /> : <img src={URL.createObjectURL(file)} alt="" />}
                      <button type="button" onClick={() => setFiles((list) => list.filter((_, i) => i !== index))} aria-label={t('delete')}><Icon name="x" size={15} /></button>
                    </div>
                  ))}
                </div>
              )}
              <div className="composer__bottom">
                <label className="btn btn--ghost btn--sm composer__attach">
                  <Icon name="image" size={17} /><span>{t('attachMedia')}</span>
                  <input type="file" accept="image/*,video/*" multiple onChange={(event) => setFiles(Array.from(event.target.files ?? []))} />
                </label>
                <label className="visually-hidden" htmlFor="post-visibility">{t('visibility')}</label>
                <select id="post-visibility" value={visibility} onChange={(event) => setVisibility(event.target.value as 'public' | 'followers')}>
                  <option value="public">{t('public')}</option>
                  <option value="followers">{t('followers')}</option>
                </select>
                <button type="submit" className="btn btn--primary btn--sm" disabled={busy || (!body.trim() && files.length === 0)}>{t('post')}</button>
              </div>
            </form>
          )}

          <div className="tabs" role="tablist" aria-label={t('home')}>
            <button type="button" role="tab" aria-selected={scope === 'all'} className={scope === 'all' ? 'is-active' : ''} onClick={() => setScope('all')}>{t('forYou')}</button>
            <button type="button" role="tab" aria-selected={scope === 'following'} className={scope === 'following' ? 'is-active' : ''} onClick={() => setScope('following')}>{t('following')}</button>
          </div>

          {sharedPost && <PostCard post={sharedPost} />}
          <InfiniteList<Post> fetchPage={fetchFeed} resetKey={`${scope}-${feedKey}`} keyOf={(post) => post.id}
            renderItem={(post) => <PostCard post={post} />}
            empty={<EmptyState title={t('noPosts')} icon="sparkles" />} />
        </div>

        <aside className="page-grid__side">
          {user && <div className="card side-card">
            <h3>{t('creators')}</h3>
            {suggested.length ? suggested.slice(0, 6).map((person) => <UserListItem key={person.id} user={person} compact />)
              : <p className="muted small">{t('noResults')}</p>}
          </div>}
          <div className="side-card card side-card--brand">
            <Icon name="sparkles" size={26} />
            <h3>{t('tagline')}</h3>
            <p className="muted small">{t('discover')}</p>
          </div>
        </aside>
      </div>
    </div>
  );
}
