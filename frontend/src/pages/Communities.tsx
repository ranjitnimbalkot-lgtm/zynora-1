import { useCallback, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Icon } from '../components/Icon';
import { InfiniteList } from '../components/InfiniteList';
import { Modal } from '../components/Modal';
import { EmptyState } from '../components/States';
import { api, errorMessage, mediaUrl } from '../lib/api';
import { useAuth } from '../lib/auth';
import { useI18n } from '../lib/i18n';
import { useToast } from '../lib/toast';
import type { Community, Paginated } from '../lib/types';
import { FormField } from '../components/FormField';

export function Communities() {
  const { t } = useI18n();
  const { user } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();
  const [mine, setMine] = useState(false);
  const [reload, setReload] = useState(0);
  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState({ name: '', slug: '', description: '', rules: '', is_private: false });
  const [busy, setBusy] = useState(false);

  const fetchCommunities = useCallback((cursor: number | null, signal?: AbortSignal) =>
    api.get<Paginated<Community>>(`/communities?limit=20${mine ? '&mine=true' : ''}${cursor ? `&cursor=${cursor}` : ''}`, signal), [mine]);

  const create = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    try {
      const community = await api.post<Community>('/communities', form);
      setCreateOpen(false);
      setForm({ name: '', slug: '', description: '', rules: '', is_private: false });
      setReload((value) => value + 1);
      toast(t('create'), 'success');
      navigate(`/communities/${community.slug}`);
    } catch (err) {
      toast(errorMessage(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="page">
      <div className="page-heading">
        <div><h1>{t('communities')}</h1><p className="muted">{t('discover')}</p></div>
        {user && <button type="button" className="btn btn--primary" onClick={() => setCreateOpen(true)}><Icon name="plus" size={17} />{t('createCommunity')}</button>}
      </div>
      <div className="tabs" role="tablist">
        <button type="button" role="tab" aria-selected={!mine} className={!mine ? 'is-active' : ''} onClick={() => setMine(false)}>{t('all')}</button>
        {user && <button type="button" role="tab" aria-selected={mine} className={mine ? 'is-active' : ''} onClick={() => setMine(true)}>{t('joined')}</button>}
      </div>
      <div className="community-grid">
        <InfiniteList<Community> fetchPage={fetchCommunities} resetKey={`${mine}-${reload}`} keyOf={(item) => item.id}
          renderItem={(community) => (
            <Link to={`/communities/${community.slug}`} className="card community-card">
              <div className="community-card__cover" style={community.cover_url ? { backgroundImage: `url(${mediaUrl(community.cover_url)})` } : undefined}>
                <span className="community-card__avatar">
                  {community.avatar_url ? <img src={mediaUrl(community.avatar_url)} alt="" /> : <Icon name="users" size={22} />}
                </span>
              </div>
              <h3>{community.name} {community.is_private && <Icon name="lock" size={14} />}</h3>
              <p className="muted small">{community.description || t('about')}</p>
              <div className="community-card__foot">
                <span className="muted small">{community.member_count} {t('members').toLowerCase()}</span>
                {community.joined && <span className="chip">{t('joined')}</span>}
              </div>
            </Link>
          )}
          empty={<EmptyState title={t('noCommunities')} icon="users" />} />
      </div>

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title={t('createCommunity')}>
        <form className="stack" onSubmit={(event) => void create(event)}>
          <FormField name="community-name" label={t('communityName')} value={form.name} required
            onChange={(event) => setForm({ ...form, name: event.target.value })} />
          <FormField name="community-slug" label="URL" value={form.slug} onChange={(event) => setForm({ ...form, slug: event.target.value })} />
          <FormField name="community-description" label={t('communityDesc')} multiline value={form.description}
            onChange={(event) => setForm({ ...form, description: event.target.value })} />
          <FormField name="community-rules" label={t('communityRules')} multiline value={form.rules}
            onChange={(event) => setForm({ ...form, rules: event.target.value })} />
          <label className="checkbox"><input type="checkbox" checked={form.is_private} onChange={(event) => setForm({ ...form, is_private: event.target.checked })} />{t('communityPrivate')}</label>
          <div className="row row--end">
            <button type="button" className="btn btn--ghost" onClick={() => setCreateOpen(false)}>{t('cancel')}</button>
            <button type="submit" className="btn btn--primary" disabled={busy}>{t('create')}</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
