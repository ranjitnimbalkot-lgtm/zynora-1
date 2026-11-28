import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api, errorMessage, mediaUrl } from '../lib/api';
import { useAuth } from '../lib/auth';
import { useI18n } from '../lib/i18n';
import { useToast } from '../lib/toast';
import type { Post } from '../lib/types';
import { copyText, formatNumber, timeAgo } from '../lib/utils';
import { Avatar } from './Avatar';
import { CommentSection } from './CommentSection';
import { Icon } from './Icon';
import { MediaViewer } from './MediaViewer';
import { Modal } from './Modal';
import { ReportModal } from './ReportModal';

function LinkedBody({ body }: { body: string }) {
  const parts = body.split(/(#[\p{L}\p{N}_]+)/gu);
  return <p className="post__body">{parts.map((part, index) => part.startsWith('#')
    ? <Link key={index} to={`/search?q=${encodeURIComponent(part)}&type=posts`}>{part}</Link>
    : <span key={index}>{part}</span>)}</p>;
}

export function PostCard({ post, onDeleted, onUpdate }: { post: Post; onDeleted?: (id: number) => void; onUpdate?: (post: Post) => void }) {
  const { t } = useI18n();
  const { user } = useAuth();
  const { toast } = useToast();
  const [current, setCurrent] = useState(post);
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [viewer, setViewer] = useState<number | null>(null);
  const [menu, setMenu] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [editBody, setEditBody] = useState(post.body);
  const [editVisibility, setEditVisibility] = useState(post.visibility);
  const [commentCount, setCommentCount] = useState(post.comment_count);
  const [busy, setBusy] = useState(false);

  const apply = (updated: Post) => {
    setCurrent(updated);
    onUpdate?.(updated);
  };

  const toggleLike = async () => {
    try {
      const data = await api[current.liked ? 'delete' : 'post']<{ liked: boolean; like_count: number }>(`/posts/${current.id}/like`);
      apply({ ...current, liked: data.liked, like_count: data.like_count });
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
  };

  const share = async () => {
    try {
      const data = await api.post<{ share_count: number }>(`/posts/${current.id}/share`);
      apply({ ...current, share_count: data.share_count });
      const copied = await copyText(`${window.location.origin}/?post=${current.id}`);
      toast(copied ? t('linkCopied') : t('share'), 'success');
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
  };

  const saveEdit = async () => {
    setBusy(true);
    try {
      const updated = await api.patch<Post>(`/posts/${current.id}`, { body: editBody, visibility: editVisibility, community_id: current.community?.id ?? null });
      apply(updated);
      setEditOpen(false);
      toast(t('save'), 'success');
    } catch (err) {
      toast(errorMessage(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    setBusy(true);
    try {
      await api.delete(`/posts/${current.id}`);
      setDeleteOpen(false);
      onDeleted?.(current.id);
      toast(t('delete'), 'success');
    } catch (err) {
      toast(errorMessage(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  const isMine = user?.id === current.author?.id;

  return (
    <article className="card post" aria-label={`${t('post')} ${current.id}`}>
      <header className="post__header">
        <Link to={current.author ? `/profile/${current.author.username}` : '#'}>
          <Avatar user={current.author} size={44} />
        </Link>
        <div className="post__meta">
          <Link to={current.author ? `/profile/${current.author.username}` : '#'} className="post__author">
            {current.author?.display_name ?? 'Unknown'}
            {current.author?.verified && <span className="verified" title={t('verified')}><Icon name="check" size={11} /></span>}
          </Link>
          <span className="muted small">
            @{current.author?.username ?? 'unknown'} · {timeAgo(current.created_at)}
            {current.visibility === 'followers' && ` · ${t('followers')}`}
          </span>
        </div>
        <div className="post__menu-wrap">
          <button type="button" className="icon-button" aria-label={t('more')} aria-expanded={menu} onClick={() => setMenu((value) => !value)}>
            <Icon name="more" />
          </button>
          {menu && (
            <div className="dropdown" role="menu" onMouseLeave={() => setMenu(false)}>
              <button type="button" onClick={() => { setMenu(false); setCommentsOpen(true); }}><Icon name="comment" size={16} />{t('comments')}</button>
              <button type="button" onClick={() => { setMenu(false); void share(); }}><Icon name="share" size={16} />{t('copyLink')}</button>
              {isMine && <button type="button" onClick={() => { setMenu(false); setEditOpen(true); }}><Icon name="edit" size={16} />{t('editPost')}</button>}
              {(isMine || user?.is_admin) && <button type="button" className="danger" onClick={() => { setMenu(false); setDeleteOpen(true); }}><Icon name="trash" size={16} />{t('deletePost')}</button>}
              {!isMine && <button type="button" className="danger" onClick={() => { setMenu(false); setReportOpen(true); }}><Icon name="flag" size={16} />{t('report')}</button>}
            </div>
          )}
        </div>
      </header>

      {current.body && <LinkedBody body={current.body} />}
      {current.community && <Link to={`/communities/${current.community.slug}`} className="chip chip--link"><Icon name="users" size={13} />{current.community.name}</Link>}

      {current.media.length > 0 && (
        <div className={`post__media post__media--${Math.min(current.media.length, 4)}`}>
          {current.media.map((item, index) => item.kind === 'video'
            ? <video key={item.id} src={mediaUrl(item.url)} controls playsInline preload="metadata" />
            : <button type="button" key={item.id} className="post__media-image" onClick={() => setViewer(index)} aria-label="Open media">
              <img src={mediaUrl(item.url)} alt="" loading="lazy" />
            </button>)}
        </div>
      )}

      <div className="post__counts muted small">
        <span>{formatNumber(current.like_count)} {t('likes')}</span>
        <button type="button" onClick={() => setCommentsOpen((value) => !value)}>{formatNumber(commentCount)} {t('comments')}</button>
        <span>{formatNumber(current.share_count)} {t('shares')}</span>
      </div>

      <footer className="post__actions">
        <button type="button" className={current.liked ? 'is-active' : ''} onClick={() => void toggleLike()} aria-pressed={current.liked}>
          <Icon name="heart" size={19} filled={current.liked} /><span>{t(current.liked ? 'unlike' : 'like')}</span>
        </button>
        <button type="button" className={commentsOpen ? 'is-active' : ''} onClick={() => setCommentsOpen((value) => !value)} aria-expanded={commentsOpen}>
          <Icon name="comment" size={19} /><span>{t('comment')}</span>
        </button>
        <button type="button" onClick={() => void share()}><Icon name="share" size={19} /><span>{t('share')}</span></button>
      </footer>

      {commentsOpen && <CommentSection targetType="post" targetId={current.id} count={commentCount} onCountChange={setCommentCount} />}

      {viewer !== null && <MediaViewer media={current.media} index={viewer} onClose={() => setViewer(null)} onIndex={setViewer} />}

      <Modal open={editOpen} onClose={() => setEditOpen(false)} title={t('editPost')}>
        <form className="stack" onSubmit={(event) => { event.preventDefault(); void saveEdit(); }}>
          <div className="form-field">
            <label htmlFor={`edit-body-${current.id}`}>{t('writeSomething')}</label>
            <textarea id={`edit-body-${current.id}`} rows={6} value={editBody} onChange={(event) => setEditBody(event.target.value)} />
          </div>
          <div className="form-field">
            <label htmlFor={`edit-vis-${current.id}`}>{t('visibility')}</label>
            <select id={`edit-vis-${current.id}`} value={editVisibility} onChange={(event) => setEditVisibility(event.target.value as Post['visibility'])}>
              <option value="public">{t('public')}</option>
              <option value="followers">{t('followers')}</option>
            </select>
          </div>
          <div className="row row--end">
            <button type="button" className="btn btn--ghost" onClick={() => setEditOpen(false)}>{t('cancel')}</button>
            <button type="submit" className="btn btn--primary" disabled={busy}>{t('save')}</button>
          </div>
        </form>
      </Modal>

      <Modal open={deleteOpen} onClose={() => setDeleteOpen(false)} title={t('deletePost')}>
        <p>{t('deleteConfirm')}</p>
        <div className="row row--end">
          <button type="button" className="btn btn--ghost" onClick={() => setDeleteOpen(false)}>{t('cancel')}</button>
          <button type="button" className="btn btn--danger" onClick={() => void remove()} disabled={busy}>{t('delete')}</button>
        </div>
      </Modal>

      <ReportModal open={reportOpen} onClose={() => setReportOpen(false)} targetType="post" targetId={current.id} />
    </article>
  );
}
