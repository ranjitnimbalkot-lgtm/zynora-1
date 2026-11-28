import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Icon } from '../components/Icon';
import { PostCard } from '../components/PostCard';
import { EmptyState, ErrorState, Spinner } from '../components/States';
import { UserListItem } from '../components/UserListItem';
import { VideoCard } from '../components/VideoCard';
import { api, errorMessage } from '../lib/api';
import { useI18n } from '../lib/i18n';
import type { Community, Post, SearchResults, UserPublic, Video } from '../lib/types';

type SearchType = 'all' | 'users' | 'posts' | 'hashtags' | 'communities' | 'videos';

export function Search() {
  const { t } = useI18n();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const q = params.get('q') ?? '';
  const type = (params.get('type') ?? 'all') as SearchType;
  const [input, setInput] = useState(q);
  const [results, setResults] = useState<SearchResults | null>(null);
  const [cursor, setCursor] = useState<number | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => setInput(q), [q]);

  const load = useCallback(async (nextCursor: number | null, reset: boolean) => {
    if (!q.trim()) return;
    setLoading(true);
    setError('');
    try {
      const data = await api.get<SearchResults>(`/search?q=${encodeURIComponent(q)}&type=${type}&limit=20${nextCursor ? `&cursor=${nextCursor}` : ''}`);
      setResults((current) => reset || !current ? data : {
        ...current,
        posts: [...(current.posts ?? []), ...(data.posts ?? [])],
        videos: [...(current.videos ?? []), ...(data.videos ?? [])],
        posts_next_cursor: data.posts_next_cursor,
        videos_next_cursor: data.videos_next_cursor,
      });
      const next = type === 'videos' ? data.videos_next_cursor : data.posts_next_cursor;
      setCursor(next ?? null);
      setHasMore(!!next);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [q, type]);

  useEffect(() => {
    setResults(null);
    setCursor(null);
    setHasMore(false);
    if (q.trim()) void load(null, true);
  }, [q, type, load]);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (input.trim()) setParams({ q: input.trim(), type });
  };

  const selectType = (value: SearchType) => setParams({ q, type: value });

  const tabs: SearchType[] = ['all', 'users', 'posts', 'hashtags', 'communities', 'videos'];
  const labels: Record<SearchType, string> = {
    all: t('all'), users: t('users'), posts: t('posts'), hashtags: t('hashtags'), communities: t('communities'), videos: t('videos'),
  };

  return (
    <div className="page search-page">
      <form className="search-page__form" onSubmit={submit} role="search">
        <Icon name="search" size={21} />
        <input type="search" value={input} onChange={(event) => setInput(event.target.value)} placeholder={t('searchPlaceholder')} aria-label={t('search')} autoFocus />
        <button type="submit" className="btn btn--primary btn--sm">{t('search')}</button>
      </form>
      <div className="tabs" role="tablist">
        {tabs.map((item) => <button type="button" key={item} role="tab" aria-selected={type === item}
          className={type === item ? 'is-active' : ''} onClick={() => selectType(item)}>{labels[item]}</button>)}
      </div>

      {!q && <EmptyState title={t('emptySearch')} icon="search" />}
      {error && <ErrorState message={error} onRetry={() => void load(null, true)} />}
      {loading && !results && <Spinner />}
      {results && (
        <div className="stack">
          {(type === 'all' || type === 'users') && <section className="section">
            <h2 className="section-title">{t('users')}</h2>
            <div className="card result-list">
              {results.users?.length ? results.users.map((person: UserPublic) => <UserListItem key={person.id} user={person} />)
                : <p className="muted center-text">{t('noResults')}</p>}
            </div>
          </section>}
          {(type === 'all' || type === 'posts') && <section className="section">
            <h2 className="section-title">{t('posts')}</h2>
            {results.posts?.length ? results.posts.map((post: Post) => <PostCard key={post.id} post={post} />)
              : <EmptyState title={t('noResults')} icon="post" />}
          </section>}
          {(type === 'all' || type === 'hashtags') && <section className="section">
            <h2 className="section-title">{t('hashtags')}</h2>
            <div className="chips-row">
              {results.hashtags?.length ? results.hashtags.map((tag) => <Link key={tag.tag} className="chip chip--link"
                to={`/search?q=${encodeURIComponent(`#${tag.tag}`)}&type=posts`}>#{tag.tag} <small>{tag.count}</small></Link>)
                : <p className="muted">{t('noResults')}</p>}
            </div>
          </section>}
          {(type === 'all' || type === 'communities') && <section className="section">
            <h2 className="section-title">{t('communities')}</h2>
            <div className="community-grid">
              {results.communities?.length ? results.communities.map((community: Community) => (
                <Link className="card community-card" key={community.id} to={`/communities/${community.slug}`}>
                  <strong>{community.name}</strong>
                  <p className="muted small">{community.description}</p>
                  <span className="muted small">{community.member_count} {t('members').toLowerCase()}</span>
                </Link>
              )) : <p className="muted">{t('noResults')}</p>}
            </div>
          </section>}
          {type === 'videos' && <section className="section">
            <h2 className="section-title">{t('videos')}</h2>
            <div className="video-grid">
              {results.videos?.length ? results.videos.map((video: Video) => <VideoCard key={video.id} video={video} />)
                : <EmptyState title={t('noResults')} icon="video" />}
            </div>
          </section>}
          {hasMore && !loading && <button type="button" className="btn btn--ghost" onClick={() => void load(cursor, false)}>{t('viewAll')}</button>}
          {loading && <Spinner />}
        </div>
      )}
    </div>
  );
}
