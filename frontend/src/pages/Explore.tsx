import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Icon } from '../components/Icon';
import { PostCard } from '../components/PostCard';
import { EmptyState, ErrorState, Spinner } from '../components/States';
import { UserListItem } from '../components/UserListItem';
import { api, errorMessage, mediaUrl } from '../lib/api';
import { useI18n } from '../lib/i18n';
import type { ExploreData } from '../lib/types';

export function Explore() {
  const { t } = useI18n();
  const [data, setData] = useState<ExploreData | null>(null);
  const [error, setError] = useState('');

  const load = () => {
    setError('');
    void api.get<ExploreData>('/search/explore').then(setData).catch((err) => setError(errorMessage(err)));
  };
  useEffect(load, []);

  if (error) return <div className="page"><ErrorState message={error} onRetry={load} /></div>;
  if (!data) return <Spinner />;

  return (
    <div className="page explore-page">
      <div className="page-heading"><div><h1>{t('explore')}</h1><p className="muted">{t('discover')}</p></div></div>

      <section className="section">
        <h2 className="section-title"><Icon name="sparkles" size={18} />{t('trends')}</h2>
        <div className="chips-row">
          {data.trending_hashtags.map((tag) => <Link key={tag.tag} to={`/search?q=${encodeURIComponent(`#${tag.tag}`)}&type=posts`} className="chip chip--link">
            #{tag.tag} <small>{tag.count}</small>
          </Link>)}
          {data.trending_hashtags.length === 0 && <p className="muted">{t('noResults')}</p>}
        </div>
      </section>

      <section className="section">
        <h2 className="section-title">{t('popularPosts')}</h2>
        {data.popular_posts.length ? <div className="explore-posts">{data.popular_posts.map((post) => <PostCard key={post.id} post={post} />)}</div>
          : <EmptyState title={t('noPosts')} />}
      </section>

      <div className="explore-columns">
        <section className="section">
          <h2 className="section-title">{t('creators')}</h2>
          <div className="card result-list">
            {data.creators.length ? data.creators.map((person) => <UserListItem key={person.id} user={person} />)
              : <p className="muted center-text">{t('noResults')}</p>}
          </div>
        </section>
        <section className="section">
          <h2 className="section-title">{t('communities')}</h2>
          <div className="stack">
            {data.communities.length ? data.communities.map((community) => (
              <Link key={community.id} to={`/communities/${community.slug}`} className="card community-row">
                <span className="community-row__avatar">
                  {community.avatar_url ? <img src={mediaUrl(community.avatar_url)} alt="" /> : <Icon name="users" size={20} />}
                </span>
                <span><strong>{community.name}</strong><small className="muted">{community.member_count} {t('members').toLowerCase()}</small></span>
                <Icon name="chevronRight" size={17} />
              </Link>
            )) : <p className="muted center-text">{t('noResults')}</p>}
          </div>
        </section>
      </div>
    </div>
  );
}
