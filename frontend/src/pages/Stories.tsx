import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Avatar } from '../components/Avatar';
import { Icon } from '../components/Icon';
import { Modal } from '../components/Modal';
import { EmptyState, ErrorState, Spinner } from '../components/States';
import { UserListItem } from '../components/UserListItem';
import { api, errorMessage, mediaUrl } from '../lib/api';
import { useAuth } from '../lib/auth';
import { useI18n } from '../lib/i18n';
import { useToast } from '../lib/toast';
import type { Story, StoryGroup, UserPublic } from '../lib/types';
import { timeAgo } from '../lib/utils';
import { FormField } from '../components/FormField';

export function Stories() {
  const { t } = useI18n();
  const { user } = useAuth();
  const { toast } = useToast();
  const [params, setParams] = useSearchParams();
  const [groups, setGroups] = useState<StoryGroup[]>([]);
  const [mine, setMine] = useState<Story[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [viewerGroup, setViewerGroup] = useState<number | null>(null);
  const [viewerStory, setViewerStory] = useState(0);
  const [progress, setProgress] = useState(0);
  const [viewersStory, setViewersStory] = useState<Story | null>(null);
  const [viewers, setViewers] = useState<{ user: UserPublic; viewed_at: string }[]>([]);
  const [form, setForm] = useState({ caption: '', visibility: 'public', hours: 24 });
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [inbox, own] = await Promise.all([
        api.get<{ items: StoryGroup[] }>('/stories?limit=30'),
        api.get<{ items: Story[] }>('/stories/me'),
      ]);
      setGroups(inbox.items);
      setMine(own.items);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  useEffect(() => {
    const authorId = params.get('user');
    if (!authorId || loading) return;
    const index = groups.findIndex((group) => String(group.user?.id) === authorId);
    if (index >= 0) { setViewerGroup(index); setViewerStory(0); }
    setParams({}, { replace: true });
  }, [params, groups, loading, setParams]);

  const group = viewerGroup !== null ? groups[viewerGroup] : null;
  const story = group?.stories[viewerStory];

  const closeViewer = useCallback(() => {
    setViewerGroup(null);
    void load();
  }, [load]);

  const advance = useCallback((direction: 1 | -1) => {
    if (!group) return;
    if (viewerStory + direction >= group.stories.length) closeViewer();
    else if (viewerStory + direction < 0) setProgress(0);
    else setViewerStory((value) => value + direction);
  }, [group, viewerStory, closeViewer]);

  useEffect(() => {
    if (!story || !group) return;
    void api.get<Story>(`/stories/${story.id}`).then(() => undefined).catch(() => undefined);
    setProgress(0);
    const started = Date.now();
    const timer = window.setInterval(() => {
      const value = Math.min(100, ((Date.now() - started) / 5000) * 100);
      setProgress(value);
      if (value >= 100) { window.clearInterval(timer); advance(1); }
    }, 100);
    return () => window.clearInterval(timer);
  }, [story?.id, group?.user?.id, advance]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (viewerGroup === null) return;
      if (event.key === 'Escape') closeViewer();
      if (event.key === 'ArrowRight') advance(1);
      if (event.key === 'ArrowLeft') advance(-1);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [viewerGroup, advance, closeViewer]);

  const create = async (event: FormEvent) => {
    event.preventDefault();
    if (!file) return;
    setBusy(true);
    const data = new FormData();
    data.append('file', file);
    data.append('caption', form.caption);
    data.append('visibility', form.visibility);
    data.append('hours', String(form.hours));
    try {
      await api.upload('/stories', data);
      setCreateOpen(false);
      setFile(null);
      setForm({ caption: '', visibility: 'public', hours: 24 });
      await load();
      toast(t('story'), 'success');
    } catch (err) {
      toast(errorMessage(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  const remove = async (id: number) => {
    try {
      await api.delete(`/stories/${id}`);
      await load();
      toast(t('delete'), 'success');
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
  };

  const openViewers = async (item: Story) => {
    try {
      const data = await api.get<{ items: { user: UserPublic; viewed_at: string }[] }>(`/stories/${item.id}/viewers`);
      setViewers(data.items);
      setViewersStory(item);
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
  };

  if (loading) return <Spinner />;
  if (error) return <div className="page"><ErrorState message={error} onRetry={() => void load()} /></div>;

  return (
    <div className="page stories-page">
      <div className="page-heading">
        <div><h1>{t('storiesTitle')}</h1><p className="muted">{t('discover')}</p></div>
        {user && <button type="button" className="btn btn--primary" onClick={() => setCreateOpen(true)}><Icon name="plus" size={17} />{t('addStory')}</button>}
      </div>

      <section className="story-feed" aria-label={t('storiesTitle')}>
        {groups.length === 0 ? <EmptyState title={t('noResults')} icon="sparkles" /> : groups.map((item, index) => (
          <button type="button" key={item.user?.id ?? index} className={`story-card ${item.has_unviewed ? 'story-card--new' : ''}`}
            onClick={() => { setViewerGroup(index); setViewerStory(0); }}>
            <div className="story-card__thumb">
              {item.stories[0]?.media?.kind === 'video'
                ? <video src={mediaUrl(item.stories[0].media.url)} muted playsInline />
                : <img src={mediaUrl(item.stories[0]?.media?.url)} alt="" />}
              <Avatar user={item.user} size={42} ring />
            </div>
            <strong>{item.user?.display_name}</strong>
            <span className="muted small">{item.stories.length} {t('story').toLowerCase()} · {timeAgo(item.stories[0]?.created_at)}</span>
          </button>
        ))}
      </section>

      {mine.length > 0 && (
        <section className="section">
          <h2 className="section-title">{t('myStories')}</h2>
          <div className="story-mine">
            {mine.map((item) => (
              <div className="card story-mine__item" key={item.id}>
                {item.media?.kind === 'video'
                  ? <video src={mediaUrl(item.media.url)} controls muted playsInline />
                  : <img src={mediaUrl(item.media?.url)} alt="" />}
                <div className="story-mine__meta">
                  <span className="muted small">{timeAgo(item.created_at)} · {item.viewers_count ?? 0} {t('viewers').toLowerCase()}</span>
                  <div className="row row--gap">
                    <button type="button" className="btn btn--ghost btn--sm" onClick={() => void openViewers(item)}>{t('viewers')}</button>
                    <button type="button" className="btn btn--ghost btn--sm danger" onClick={() => void remove(item.id)}><Icon name="trash" size={15} /></button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title={t('addStory')}>
        <form className="stack" onSubmit={(event) => void create(event)}>
          <div className="form-field"><label htmlFor="story-file">{t('attachMedia')}</label>
            <input id="story-file" type="file" accept="image/*,video/*" onChange={(event) => setFile(event.target.files?.[0] ?? null)} required />
          </div>
          <FormField name="story-caption" label={t('caption')} value={form.caption} onChange={(event) => setForm({ ...form, caption: event.target.value })} />
          <div className="form-field"><label htmlFor="story-visibility">{t('visibility')}</label>
            <select id="story-visibility" value={form.visibility} onChange={(event) => setForm({ ...form, visibility: event.target.value })}>
              <option value="public">{t('public')}</option><option value="followers">{t('followers')}</option>
            </select>
          </div>
          <div className="form-field"><label htmlFor="story-hours">{t('hours')}</label>
            <input id="story-hours" type="number" min={1} max={168} value={form.hours} onChange={(event) => setForm({ ...form, hours: Number(event.target.value) })} />
          </div>
          <div className="row row--end">
            <button type="button" className="btn btn--ghost" onClick={() => setCreateOpen(false)}>{t('cancel')}</button>
            <button type="submit" className="btn btn--primary" disabled={busy || !file}>{t('create')}</button>
          </div>
        </form>
      </Modal>

      {group && story && (
        <div className="story-viewer" role="dialog" aria-modal="true" aria-label={t('viewStory')}>
          <button type="button" className="story-viewer__close icon-button" onClick={closeViewer} aria-label={t('close')}><Icon name="x" size={26} /></button>
          <div className="story-viewer__progress">
            {group.stories.map((item, index) => (
              <span key={item.id}><i style={{ width: index < viewerStory ? '100%' : index === viewerStory ? `${progress}%` : '0%' }} /></span>
            ))}
          </div>
          <div className="story-viewer__head">
            <Avatar user={group.user} size={36} />
            <strong>{group.user?.display_name}</strong>
            <span className="muted small">{timeAgo(story.created_at)}</span>
          </div>
          <div className="story-viewer__media">
            {story.media?.kind === 'video'
              ? <video key={story.id} src={mediaUrl(story.media.url)} autoPlay playsInline />
              : <img key={story.id} src={mediaUrl(story.media?.url)} alt="" />}
          </div>
          {story.caption && <p className="story-viewer__caption">{story.caption}</p>}
          <button type="button" className="story-viewer__nav story-viewer__nav--left" onClick={() => advance(-1)} aria-label={t('back')}><Icon name="chevronLeft" size={26} /></button>
          <button type="button" className="story-viewer__nav story-viewer__nav--right" onClick={() => advance(1)} aria-label={t('next')}><Icon name="chevronRight" size={26} /></button>
        </div>
      )}

      <Modal open={viewersStory !== null} onClose={() => setViewersStory(null)} title={`${t('viewers')} (${viewers.length})`}>
        {viewers.length ? viewers.map((item) => <UserListItem key={item.user.id} user={item.user} showFollow={false} />)
          : <EmptyState title={t('noResults')} icon="eye" />}
      </Modal>
    </div>
  );
}
