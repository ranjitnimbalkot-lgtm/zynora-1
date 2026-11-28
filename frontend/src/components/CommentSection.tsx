import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, errorMessage } from '../lib/api';
import { useAuth } from '../lib/auth';
import { useI18n } from '../lib/i18n';
import { useToast } from '../lib/toast';
import type { Comment, Paginated } from '../lib/types';
import { timeAgo } from '../lib/utils';
import { Avatar } from './Avatar';
import { EmptyState } from './States';
import { Icon } from './Icon';

interface Props {
  targetType: 'post' | 'video';
  targetId: number;
  count: number;
  onCountChange?: (count: number) => void;
}

export function CommentSection({ targetType, targetId, count, onCountChange }: Props) {
  const { t } = useI18n();
  const { user } = useAuth();
  const { toast } = useToast();
  const [body, setBody] = useState('');
  const [replyTo, setReplyTo] = useState<Comment | null>(null);
  const [refresh, setRefresh] = useState(0);
  const [replies, setReplies] = useState<Comment[]>([]);
  const [busy, setBusy] = useState(false);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const endpoint = `/${targetType}s/${targetId}`;

  const loadComments = async (cursor: number | null, signal?: AbortSignal): Promise<Paginated<Comment>> => {
    const data = await api.get<Paginated<Comment>>(`${endpoint}/comments?limit=20${cursor ? `&cursor=${cursor}` : ''}`, signal);
    setReplies(data.items);
    return data;
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!body.trim()) return;
    setBusy(true);
    try {
      const created = await api.post<Comment>(`${endpoint}/comments`, { body, target_type: targetType, parent_id: replyTo?.id ?? null });
      setBody('');
      setReplyTo(null);
      setRefresh((value) => value + 1);
      onCountChange?.(count + 1);
      if (created.parent_id && !replies.some((item) => item.id === created.id)) {
        setReplies((list) => [...list, created]);
      }
    } catch (err) {
      toast(errorMessage(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  const remove = async (id: number) => {
    try {
      await api.delete(`${endpoint}/comments/${id}`);
      setRefresh((value) => value + 1);
      onCountChange?.(Math.max(0, count - 1));
      toast(t('delete'), 'success');
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
  };

  const CommentRow = ({ comment, nested = false }: { comment: Comment; nested?: boolean }) => (
    <div className={`comment ${nested ? 'comment--nested' : ''}`}>
      <Link to={comment.author ? `/profile/${comment.author.username}` : '#'}><Avatar user={comment.author} size={nested ? 28 : 34} /></Link>
      <div className="comment__body">
        <div className="comment__meta">
          <strong>{comment.author?.display_name ?? 'Unknown'}</strong>
          <span className="muted">{timeAgo(comment.created_at)}</span>
        </div>
        <p>{comment.body}</p>
        <div className="comment__actions">
          <button type="button" onClick={() => { setReplyTo(comment); inputRef.current?.focus(); }}>{t('reply')}</button>
          {(user?.is_admin || comment.author?.id === user?.id) && (
            <button type="button" onClick={() => void remove(comment.id)}>{t('delete')}</button>
          )}
        </div>
        {!nested && replies.filter((child) => child.parent_id === comment.id).map((child) => (
          <CommentRow key={child.id} comment={child} nested />
        ))}
      </div>
    </div>
  );

  return (
    <div className="comment-section">
      <h3 className="section-title">{t('comments')} <span className="muted">({count})</span></h3>
      {user && (
        <form className="comment-composer" onSubmit={(event) => void submit(event)}>
          <Avatar user={user} size={34} />
          <div className="comment-composer__field">
            {replyTo && <div className="comment-composer__reply">{t('replyingTo', { name: replyTo.author?.display_name ?? '' })}
              <button type="button" onClick={() => setReplyTo(null)} aria-label={t('cancel')}><Icon name="x" size={14} /></button></div>}
            <textarea ref={inputRef} value={body} onChange={(event) => setBody(event.target.value)}
              placeholder={t('typeMessage')} rows={2} aria-label={t('comment')} />
            <button type="submit" className="btn btn--primary btn--sm" disabled={busy || !body.trim()}>{t('send')}</button>
          </div>
        </form>
      )}
      <div key={refresh} className="comment-list">
        <CommentList targetType={targetType} targetId={targetId} load={loadComments} render={(comment) => <CommentRow key={comment.id} comment={comment} />} />
      </div>
    </div>
  );
}

function CommentList({ load, render }: {
  targetType: 'post' | 'video';
  targetId: number;
  load: (cursor: number | null, signal?: AbortSignal) => Promise<Paginated<Comment>>;
  render: (comment: Comment) => React.ReactNode;
}) {
  const { t } = useI18n();
  const [items, setItems] = useState<Comment[]>([]);
  const [cursor, setCursor] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(true);
  const loadRef = useRef(load);
  loadRef.current = load;
  const busy = useRef(false);

  const fetchMore = async (cursorValue: number | null, reset: boolean) => {
    if (busy.current) return;
    busy.current = true;
    setLoading(true);
    setError(null);
    try {
      const page = await loadRef.current(cursorValue);
      setItems((current) => reset ? page.items : [...current, ...page.items]);
      setCursor(page.next_cursor ?? null);
      setHasMore(page.has_more ?? !!page.next_cursor);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
      busy.current = false;
    }
  };

  // The parent remounts this list (via key) whenever a comment is added or removed.
  useEffect(() => {
    void fetchMore(null, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <>
      {items.filter((item) => !item.parent_id).map(render)}
      {loading && <div className="center-pad"><span className="spinner spinner--small" /></div>}
      {error && <EmptyState title={error} icon="refresh" action={<button type="button" className="btn btn--ghost btn--sm" onClick={() => void fetchMore(cursor, false)}>{t('retry')}</button>} />}
      {!loading && items.length === 0 && !error && <p className="muted center-text">{t('noResults')}</p>}
      {hasMore && !loading && <button type="button" className="btn btn--ghost btn--sm" onClick={() => void fetchMore(cursor, false)}>{t('viewAll')}</button>}
    </>
  );
}
