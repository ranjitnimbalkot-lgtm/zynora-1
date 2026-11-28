import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, errorMessage, mediaUrl } from '../lib/api';
import { useAuth } from '../lib/auth';
import { useI18n } from '../lib/i18n';
import { useToast } from '../lib/toast';
import type { Video } from '../lib/types';
import { copyText, formatNumber, timeAgo } from '../lib/utils';
import { Avatar } from './Avatar';
import { CommentSection } from './CommentSection';
import { Icon } from './Icon';
import { Modal } from './Modal';
import { ReportModal } from './ReportModal';

export function VideoCard({ video }: { video: Video }) {
  const { t } = useI18n();
  return (
    <Link to={`/videos/${video.id}`} className="card video-card">
      <div className="video-card__thumb">
        {video.thumbnail ? <img src={mediaUrl(video.thumbnail.url)} alt="" loading="lazy" />
          : video.media?.kind === 'video' ? <video src={mediaUrl(video.media.url)} preload="metadata" muted playsInline />
            : <div className="video-card__placeholder"><Icon name="video" size={34} /></div>}
        <span className="video-card__play"><Icon name="play" size={20} filled /></span>
        <span className="video-card__duration">{video.category}</span>
      </div>
      <div className="video-card__info">
        <h3>{video.title || t('watchVideo')}</h3>
        <div className="muted small row row--gap">
          <Avatar user={video.creator} size={24} />
          <span>{video.creator?.display_name ?? 'Unknown'}</span>
          <span>· {formatNumber(video.views)} {t('views')}</span>
          <span>· {timeAgo(video.created_at)}</span>
        </div>
      </div>
    </Link>
  );
}

export function ReelCard({ video, onDelete }: { video: Video; onDelete?: (id: number) => void }) {
  const { t } = useI18n();
  const { user } = useAuth();
  const { toast } = useToast();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [liked, setLiked] = useState(video.liked);
  const [likeCount, setLikeCount] = useState(video.like_count);
  const [subscribed, setSubscribed] = useState(video.subscribed);
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [muted, setMuted] = useState(true);
  const [busy, setBusy] = useState(false);
  const creatorId = video.creator?.id;

  useEffect(() => {
    const node = videoRef.current;
    if (!node) return;
    const observer = new IntersectionObserver((entries) => {
      if (entries[0]?.isIntersecting) void node.play().catch(() => undefined);
      else node.pause();
    }, { threshold: 0.6 });
    observer.observe(node);
    return () => observer.disconnect();
  }, [video.id]);

  const toggleLike = async () => {
    try {
      const data = await api[liked ? 'delete' : 'post']<{ liked: boolean; like_count: number }>(`/videos/${video.id}/like`);
      setLiked(data.liked);
      setLikeCount(data.like_count);
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
  };

  const toggleSubscribe = async () => {
    if (!creatorId) return;
    setBusy(true);
    try {
      await api[subscribed ? 'delete' : 'post'](`/users/${creatorId}/subscribe`);
      setSubscribed(!subscribed);
    } catch (err) {
      toast(errorMessage(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  const share = async () => {
    const copied = await copyText(`${window.location.origin}/videos/${video.id}`);
    toast(copied ? t('linkCopied') : t('share'), 'success');
  };

  return (
    <article className="reel">
      <video ref={videoRef} src={mediaUrl(video.media?.url)} loop muted={muted} playsInline controls={false} preload="metadata" />
      <button type="button" className="reel__mute" onClick={() => setMuted((value) => !value)} aria-label={muted ? 'Unmute' : 'Mute'}>
        <Icon name={muted ? 'mute' : 'volume'} size={18} />
      </button>
      <div className="reel__overlay">
        <div className="reel__creator">
          <Link to={creatorId ? `/profile/${video.creator?.username}` : '#'}><Avatar user={video.creator} size={38} ring /></Link>
          <div>
            <Link to={creatorId ? `/profile/${video.creator?.username}` : '#'}><strong>{video.creator?.display_name}</strong></Link>
            <span className="muted small">{timeAgo(video.created_at)}</span>
          </div>
          {creatorId && creatorId !== user?.id && (
            <button type="button" className={`btn btn--sm ${subscribed ? 'btn--ghost' : 'btn--primary'}`} onClick={() => void toggleSubscribe()} disabled={busy}>
              {subscribed ? t('subscribed') : t('subscribe')}
            </button>
          )}
        </div>
        {video.title && <h3>{video.title}</h3>}
        {video.description && <p>{video.description}</p>}
        {video.category && <span className="chip">{video.category}</span>}
      </div>
      <div className="reel__actions">
        <button type="button" className={liked ? 'is-active' : ''} onClick={() => void toggleLike()} aria-label={t('like')} aria-pressed={liked}>
          <Icon name="heart" size={26} filled={liked} /><small>{formatNumber(likeCount)}</small>
        </button>
        <button type="button" onClick={() => setCommentsOpen(true)} aria-label={t('comments')}>
          <Icon name="comment" size={26} /><small>{formatNumber(video.comment_count)}</small>
        </button>
        <button type="button" onClick={() => void share()} aria-label={t('share')}>
          <Icon name="share" size={25} />
        </button>
        {user?.is_admin && <button type="button" onClick={() => { if (window.confirm(t('deleteConfirm'))) void api.delete(`/videos/${video.id}`).then(() => onDelete?.(video.id)).catch((err) => toast(errorMessage(err), 'error')); }} aria-label={t('delete')}>
          <Icon name="trash" size={24} />
        </button>}
        {creatorId !== user?.id && <button type="button" onClick={() => setReportOpen(true)} aria-label={t('report')}><Icon name="flag" size={24} /></button>}
      </div>

      <Modal open={commentsOpen} onClose={() => setCommentsOpen(false)} title={t('comments')} wide>
        <CommentSection targetType="video" targetId={video.id} count={video.comment_count} />
      </Modal>
      <ReportModal open={reportOpen} onClose={() => setReportOpen(false)} targetType="video" targetId={video.id} />
    </article>
  );
}
