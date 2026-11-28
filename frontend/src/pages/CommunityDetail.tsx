import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Avatar } from '../components/Avatar';
import { Icon } from '../components/Icon';
import { InfiniteList } from '../components/InfiniteList';
import { Modal } from '../components/Modal';
import { PostCard } from '../components/PostCard';
import { ReportModal } from '../components/ReportModal';
import { EmptyState, ErrorState, Spinner } from '../components/States';
import { api, errorMessage, mediaUrl } from '../lib/api';
import { useAuth } from '../lib/auth';
import { useI18n } from '../lib/i18n';
import { useToast } from '../lib/toast';
import type { Community, Paginated, Post, UserPublic } from '../lib/types';
import { FormField } from '../components/FormField';

export function CommunityDetail() {
  const { slug = '' } = useParams();
  const { t } = useI18n();
  const { user } = useAuth();
  const { toast } = useToast();
  const [community, setCommunity] = useState<Community | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [reload, setReload] = useState(0);
  const [membersOpen, setMembersOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [body, setBody] = useState('');
  const [form, setForm] = useState({ name: '', description: '', rules: '', is_private: false });

  const load = useCallback(async () => {
    setError('');
    try {
      const data = await api.get<Community>(`/communities/${encodeURIComponent(slug)}`);
      setCommunity(data);
      setForm({ name: data.name, description: data.description, rules: data.rules ?? '', is_private: data.is_private });
    } catch (err) {
      setError(errorMessage(err));
    }
  }, [slug]);

  useEffect(() => { void load(); }, [load]);

  const toggleJoin = async () => {
    if (!community) return;
    setBusy(true);
    try {
      await api[community.joined ? 'delete' : 'post'](`/communities/${community.id}/join`);
      await load();
      setReload((value) => value + 1);
    } catch (err) {
      toast(errorMessage(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  const publish = async (event: FormEvent) => {
    event.preventDefault();
    if (!community || !body.trim()) return;
    setBusy(true);
    try {
      await api.post('/posts', { body, visibility: 'public', media_ids: [], community_id: community.id });
      setBody('');
      setReload((value) => value + 1);
      toast(t('createPost'), 'success');
    } catch (err) {
      toast(errorMessage(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  const hidePost = async (postId: number) => {
    if (!community || !window.confirm(t('deleteConfirm'))) return;
    try {
      await api.delete(`/communities/${community.id}/posts/${postId}`);
      setReload((value) => value + 1);
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
  };

  const saveSettings = async (event: FormEvent) => {
    event.preventDefault();
    if (!community) return;
    setBusy(true);
    try {
      await api.patch(`/communities/${community.id}`, form);
      setSettingsOpen(false);
      await load();
      toast(t('save'), 'success');
    } catch (err) {
      toast(errorMessage(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  const fetchPosts = useCallback((cursor: number | null, signal?: AbortSignal) =>
    api.get<Paginated<Post>>(`/communities/${community?.id}/posts?limit=20${cursor ? `&cursor=${cursor}` : ''}`, signal), [community?.id]);

  if (error) return <div className="page"><ErrorState message={error} onRetry={() => void load()} /></div>;
  if (!community) return <Spinner />;
  const canModerate = community.role === 'admin' || community.role === 'moderator' || user?.is_admin === true;
  const canEdit = community.role === 'admin' || user?.is_admin;

  return (
    <div className="page community-detail">
      <div className="card community-hero">
        <div className="community-hero__cover" style={community.cover_url ? { backgroundImage: `url(${mediaUrl(community.cover_url)})` } : undefined} />
        <div className="community-hero__body">
          <span className="community-hero__avatar">
            {community.avatar_url ? <img src={mediaUrl(community.avatar_url)} alt="" /> : <Icon name="users" size={30} />}
          </span>
          <div className="community-hero__info">
            <h1>{community.name} {community.is_private && <Icon name="lock" size={17} />}</h1>
            <p>{community.description}</p>
            <div className="muted small row row--gap">
              <button type="button" onClick={() => setMembersOpen(true)}>{community.member_count} {t('members').toLowerCase()}</button>
              <span>· @{community.slug}</span>
              {community.creator && <span>· {t('users')} <Link to={`/profile/${community.creator.username}`}>{community.creator.display_name}</Link></span>}
            </div>
          </div>
          <div className="community-hero__actions">
            <button type="button" className={`btn ${community.joined ? 'btn--ghost' : 'btn--primary'}`} disabled={busy} onClick={() => void toggleJoin()} aria-pressed={community.joined}>
              {community.joined ? t('leave') : t('join')}
            </button>
            {canEdit && <button type="button" className="btn btn--ghost" onClick={() => setSettingsOpen(true)}><Icon name="settings" size={16} /></button>}
            <button type="button" className="btn btn--ghost" onClick={() => setReportOpen(true)} aria-label={t('report')}><Icon name="flag" size={16} /></button>
          </div>
        </div>
      </div>

      <div className="community-layout">
        <div>
          {community.joined && <form className="card composer" onSubmit={(event) => void publish(event)}>
            <textarea value={body} onChange={(event) => setBody(event.target.value)} rows={2} placeholder={t('postToCommunity')} aria-label={t('postToCommunity')} />
            <div className="composer__bottom"><span className="muted small">{t('postToCommunity')}</span>
              <button type="submit" className="btn btn--primary btn--sm" disabled={busy || !body.trim()}>{t('post')}</button>
            </div>
          </form>}
          <InfiniteList<Post> fetchPage={fetchPosts} resetKey={`community-${community.id}-${reload}`} keyOf={(post) => post.id}
            renderItem={(post) => <div className="community-post">
              <PostCard post={post} />
              {canModerate && <button type="button" className="btn btn--ghost btn--sm danger" onClick={() => void hidePost(post.id)}><Icon name="eyeOff" size={15} />{t('hide')}</button>}
            </div>}
            empty={<EmptyState title={t('noPosts')} />} />
        </div>
        <aside className="card side-card">
          <h3>{t('rules')}</h3>
          {community.rules ? <ol className="rules-list">{community.rules.split('\n').filter(Boolean).map((rule, index) => <li key={index}>{rule}</li>)}</ol>
            : <p className="muted small">{t('noResults')}</p>}
          <button type="button" className="btn btn--ghost btn--sm" onClick={() => setMembersOpen(true)}>{t('members')} ({community.member_count})</button>
        </aside>
      </div>

      <Modal open={membersOpen} onClose={() => setMembersOpen(false)} title={`${t('members')} (${community.member_count})`}>
        <CommunityMembers community={community} canModerate={canModerate} onChanged={() => { void load(); setReload((value) => value + 1); }} />
      </Modal>

      <Modal open={settingsOpen} onClose={() => setSettingsOpen(false)} title={t('settings')}>
        <form className="stack" onSubmit={(event) => void saveSettings(event)}>
          <FormField name="community-edit-name" label={t('communityName')} value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} />
          <FormField name="community-edit-desc" label={t('communityDesc')} multiline value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} />
          <FormField name="community-edit-rules" label={t('communityRules')} multiline value={form.rules} onChange={(event) => setForm({ ...form, rules: event.target.value })} />
          <label className="checkbox"><input type="checkbox" checked={form.is_private} onChange={(event) => setForm({ ...form, is_private: event.target.checked })} />{t('communityPrivate')}</label>
          <div className="row row--end">
            <button type="button" className="btn btn--ghost" onClick={() => setSettingsOpen(false)}>{t('cancel')}</button>
            <button type="submit" className="btn btn--primary" disabled={busy}>{t('save')}</button>
          </div>
        </form>
      </Modal>
      <ReportModal open={reportOpen} onClose={() => setReportOpen(false)} targetType="community" targetId={community.id} />
    </div>
  );
}

function CommunityMembers({ community, canModerate, onChanged }: { community: Community; canModerate: boolean; onChanged: () => void }) {
  const { t } = useI18n();
  const { toast } = useToast();

  const fetchMembers = useCallback((cursor: number | null, signal?: AbortSignal) =>
    api.get<Paginated<UserPublic>>(`/communities/${community.id}/members?limit=20${cursor ? `&cursor=${cursor}` : ''}`, signal), [community.id]);

  const changeRole = async (member: UserPublic, role: 'member' | 'moderator') => {
    try {
      await api.put(`/communities/${community.id}/members/${member.id}/role`, { role });
      onChanged();
    } catch (err) { toast(errorMessage(err), 'error'); }
  };

  const remove = async (member: UserPublic) => {
    if (!window.confirm(`${t('removeMember')} ${member.display_name}?`)) return;
    try {
      await api.delete(`/communities/${community.id}/members/${member.id}`);
      onChanged();
    } catch (err) { toast(errorMessage(err), 'error'); }
  };

  return (
    <InfiniteList<UserPublic> fetchPage={fetchMembers} resetKey={`members-${community.id}`} keyOf={(member) => member.id}
      renderItem={(member) => (
        <div className="user-row">
          <Avatar user={member} size={38} />
          <span><Link to={`/profile/${member.username}`}><strong>{member.display_name}</strong></Link><small className="muted">@{member.username} · {member.role}</small></span>
          {canModerate && member.role !== 'admin' && member.id !== community.creator?.id && (
            <span className="row row--gap">
              <button type="button" className="btn btn--ghost btn--sm" onClick={() => void changeRole(member, member.role === 'moderator' ? 'member' : 'moderator')}>
                {member.role === 'moderator' ? t('members') : t('makeModerator')}
              </button>
              <button type="button" className="btn btn--ghost btn--sm danger" onClick={() => void remove(member)} aria-label={t('removeMember')}><Icon name="x" size={14} /></button>
            </span>
          )}
        </div>
      )}
      empty={<EmptyState title={t('noResults')} icon="users" />} />
  );
}
