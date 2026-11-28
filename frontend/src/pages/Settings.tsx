import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Avatar } from '../components/Avatar';
import { Icon } from '../components/Icon';
import { Modal } from '../components/Modal';
import { EmptyState, Spinner } from '../components/States';
import { UserListItem } from '../components/UserListItem';
import { api, errorMessage } from '../lib/api';
import { useAuth } from '../lib/auth';
import { languageOptions, useI18n, type Language } from '../lib/i18n';
import { useRealtime } from '../lib/realtime';
import { useTheme, type Theme } from '../lib/theme';
import { useToast } from '../lib/toast';
import type { LoginHistoryItem, UserPublic } from '../lib/types';
import { downloadJson, timeAgo } from '../lib/utils';
import { FormField } from '../components/FormField';

export function Settings() {
  const { t } = useI18n();
  const { user, updateProfile, refreshUser, logout } = useAuth();
  const { theme, setTheme } = useTheme();
  const { setLang } = useI18n();
  const { toast } = useToast();
  const { refreshUnread } = useRealtime();
  const navigate = useNavigate();
  const [history, setHistory] = useState<LoginHistoryItem[]>([]);
  const [blocked, setBlocked] = useState<UserPublic[]>([]);
  const [deactivateOpen, setDeactivateOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void api.get<LoginHistoryItem[]>('/auth/login-history').then(setHistory).catch(() => undefined);
    void api.get<UserPublic[]>('/users/me/blocks').then(setBlocked).catch(() => undefined);
  }, []);

  if (!user) return <Spinner />;

  const toggle = async (key: 'is_private' | 'show_story_viewers', value: boolean) => {
    try {
      await updateProfile({ [key]: value });
      await refreshUser();
      toast(t('save'), 'success');
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
  };

  const exportData = async () => {
    try {
      const data = await api.get<unknown>('/auth/export');
      downloadJson(data, `zynora-export-${new Date().toISOString().slice(0, 10)}.json`);
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
  };

  const deactivate = async () => {
    try {
      await api.post('/auth/me/deactivate');
      await logout();
      navigate('/login');
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
  };

  const destroy = async () => {
    setBusy(true);
    try {
      await api.delete('/auth/me', { identifier: user.username, password });
      await logout();
      await refreshUnread();
      navigate('/login');
    } catch (err) {
      toast(errorMessage(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  const unblock = async (id: number) => {
    try {
      await api.delete(`/users/${id}/block`);
      setBlocked((list) => list.filter((item) => item.id !== id));
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
  };

  return (
    <div className="page settings-page">
      <div className="page-heading"><div><h1>{t('settings')}</h1><p className="muted">@{user.username}</p></div></div>

      <div className="settings-grid">
        <section className="card settings-card">
          <h2><Icon name="lock" size={18} />{t('privacy')}</h2>
          <label className="setting-row">
            <span><strong>{t('private')}</strong><small className="muted">{`@${user.username}`}</small></span>
            <input type="checkbox" checked={user.is_private} onChange={(event) => void toggle('is_private', event.target.checked)} aria-label={t('private')} />
          </label>
          <label className="setting-row">
            <span><strong>{t('showStoryViewers')}</strong></span>
            <input type="checkbox" checked={user.show_story_viewers} onChange={(event) => void toggle('show_story_viewers', event.target.checked)} aria-label={t('showStoryViewers')} />
          </label>
          <div className="setting-row">
            <span><strong>{t('dataExport')}</strong><small className="muted">JSON</small></span>
            <button type="button" className="btn btn--ghost btn--sm" onClick={() => void exportData()}><Icon name="download" size={16} />{t('exportDownload')}</button>
          </div>
        </section>

        <section className="card settings-card">
          <h2><Icon name="settings" size={18} />{t('preferences')}</h2>
          <div className="setting-row">
            <span><strong>{t('theme')}</strong></span>
            <div className="segmented">
              <button type="button" className={theme === 'dark' ? 'is-active' : ''} onClick={() => void setTheme('dark' as Theme)}>{t('dark')}</button>
              <button type="button" className={theme === 'light' ? 'is-active' : ''} onClick={() => void setTheme('light' as Theme)}>{t('light')}</button>
            </div>
          </div>
          <div className="setting-row">
            <span><strong>{t('language')}</strong></span>
            <select value={user.language} onChange={(event) => {
              const value = event.target.value as Language;
              setLang(value);
              void updateProfile({ language: value }).catch((err) => toast(errorMessage(err), 'error'));
            }} aria-label={t('language')}>
              {languageOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
            </select>
          </div>
        </section>

        <section className="card settings-card">
          <h2><Icon name="clock" size={18} />{t('loginHistory')}</h2>
          {history.length ? <div className="history-list">{history.map((item) => (
            <div key={item.id} className="history-row">
              <span className={item.success ? 'status-dot status-dot--ok' : 'status-dot status-dot--bad'} />
              <span><strong>{item.ip || '—'}</strong><small className="muted">{item.user_agent || 'Unknown device'}</small></span>
              <small className="muted">{timeAgo(item.created_at)}</small>
            </div>
          ))}</div> : <EmptyState title={t('noResults')} icon="clock" />}
        </section>

        <section className="card settings-card">
          <h2><Icon name="lock" size={18} />{t('blockedUsers')}</h2>
          {blocked.length ? blocked.map((item) => (
            <div key={item.id} className="blocked-row">
              <UserListItem user={item} showFollow={false} />
              <button type="button" className="btn btn--ghost btn--sm" onClick={() => void unblock(item.id)}>{t('unblock')}</button>
            </div>
          )) : <EmptyState title={t('noResults')} icon="user" />}
        </section>

        <section className="card settings-card settings-card--danger">
          <h2><Icon name="shield" size={18} />{t('deactivate')}</h2>
          <p className="muted small">{t('deactivateConfirm')}</p>
          <div className="row row--gap"><button type="button" className="btn btn--ghost" onClick={() => setDeactivateOpen(true)}>{t('deactivate')}</button>
            <button type="button" className="btn btn--danger" onClick={() => setDeleteOpen(true)}>{t('deleteAccount')}</button></div>
        </section>
      </div>

      <Modal open={deactivateOpen} onClose={() => setDeactivateOpen(false)} title={t('deactivate')}>
        <p>{t('deactivateConfirm')}</p>
        <div className="row row--end">
          <button type="button" className="btn btn--ghost" onClick={() => setDeactivateOpen(false)}>{t('cancel')}</button>
          <button type="button" className="btn btn--danger" onClick={() => void deactivate()}>{t('confirm')}</button>
        </div>
      </Modal>
      <Modal open={deleteOpen} onClose={() => setDeleteOpen(false)} title={t('deleteAccount')}>
        <form className="stack" onSubmit={(event) => { event.preventDefault(); void destroy(); }}>
          <p className="form-error">{t('deleteAccountConfirm')}</p>
          <FormField name="delete-password" label={t('password')} type="password" value={password} required
            onChange={(event) => setPassword(event.target.value)} />
          <div className="row row--end">
            <button type="button" className="btn btn--ghost" onClick={() => setDeleteOpen(false)}>{t('cancel')}</button>
            <button type="submit" className="btn btn--danger" disabled={busy}>{t('deleteAccount')}</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
