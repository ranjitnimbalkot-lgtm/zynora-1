import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Avatar } from '../components/Avatar';
import { CommentSection } from '../components/CommentSection';
import { Icon } from '../components/Icon';
import { ReportModal } from '../components/ReportModal';
import { ErrorState, Spinner } from '../components/States';
import { api, errorMessage, mediaUrl } from '../lib/api';
import { useAuth } from '../lib/auth';
import { useI18n } from '../lib/i18n';
import { useToast } from '../lib/toast';
import type { Video } from '../lib/types';
import { copyText, formatNumber, timeAgo } from '../lib/utils';

export function VideoWatch() {
  const { id = '' } = useParams();
  const { t } = useI18n();
  const { user } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();
  const [video, setVideo] = useState<Video | null>(null);
  const [error, setError] = useState('');
  const [reportOpen, setReportOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    setError('');
    setVideo(null);
    void api.get<Video>(`/videos/${id}`).then((data) => { if (active) setVideo(data); })
      .catch((err) => { if (active) setError(errorMessage(err)); });
    return () => { active = false; };
  }, [id]);

  const toggleLike = async () => {
    if (!video) return;
    try {
      const data = await api[video.liked ? 'delete' : 'post']<{ liked: boolean; like_count: number }>(`/videos/${video.id}/like`);
      setVideo({ ...video, liked: data.liked, like_count: data.like_count });
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
  };

  const toggleSubscribe = async () => {
    if (!video?.creator) return;
    setBusy(true);
    try {
      await api[video.subscribed ? 'delete' : 'post'](`/users/${video.creator.id}/subscribe`);
      setVideo({ ...video, subscribed: !video.subscribed });
    } catch (err) {
      toast(errorMessage(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!video || !window.confirm(t('deleteConfirm'))) return;
    try {
      await api.delete(`/videos/${video.id}`);
      navigate('/videos');
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
  };

  if (error) return <div className="page"><ErrorState message={error} onRetry={() => window.location.reload()} /></div>;
  if (!video) return <Spinner />;

  return (
    <div className="page video-watch">
      <div className="card video-watch__player">
        <video src={mediaUrl(video.media?.url)} controls autoPlay playsInline poster={mediaUrl(video.thumbnail?.url)} />
      </div>
      <div className="card video-watch__details">
        <h1>{video.title || t('watchVideo')}</h1>
        <div className="video-watch__meta muted small">
          <span>{formatNumber(video.views)} {t('views')}</span><span>· {timeAgo(video.created_at)}</span><span>· {video.category}</span>
        </div>
        <div className="video-watch__creator">
          <Link to={video.creator ? `/profile/${video.creator.username}` : '#'} className="row row--gap">
            <Avatar user={video.creator} size={44} />
            <span><strong>{video.creator?.display_name}</strong><br /><small className="muted">@{video.creator?.username}</small></span>
          </Link>
          {video.creator && video.creator.id !== user?.id && (
            <button type="button" className={`btn ${video.subscribed ? 'btn--ghost' : 'btn--primary'}`} disabled={busy} onClick={() => void toggleSubscribe()}>
              {video.subscribed ? t('subscribed') : t('subscribe')}
            </button>
          )}
          <button type="button" className={`btn ${video.liked ? 'btn--primary' : 'btn--ghost'}`} onClick={() => void toggleLike()} aria-pressed={video.liked}>
            <Icon name="heart" size={17} filled={video.liked} /> {formatNumber(video.like_count)}
          </button>
          <button type="button" className="btn btn--ghost" onClick={async () => {
            const ok = await copyText(`${window.location.origin}/videos/${video.id}`);
            toast(ok ? t('linkCopied') : t('share'), 'success');
          }}><Icon name="share" size={17} /></button>
          {(user?.is_admin || video.creator?.id === user?.id) && <button type="button" className="btn btn--ghost danger" onClick={() => void remove()}><Icon name="trash" size={17} /></button>}
          {video.creator?.id !== user?.id && <button type="button" className="btn btn--ghost" onClick={() => setReportOpen(true)} aria-label={t('report')}><Icon name="flag" size={17} /></button>}
        </div>
        {video.description && <p className="video-watch__description">{video.description}</p>}
      </div>
      <div className="card">
        <CommentSection targetType="video" targetId={video.id} count={video.comment_count}
          onCountChange={(count) => setVideo({ ...video, comment_count: count })} />
      </div>
      <ReportModal open={reportOpen} onClose={() => setReportOpen(false)} targetType="video" targetId={video.id} />
    </div>
  );
}
