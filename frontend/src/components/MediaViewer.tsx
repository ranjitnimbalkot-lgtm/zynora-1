import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { mediaUrl } from '../lib/api';
import { useI18n } from '../lib/i18n';
import type { Media } from '../lib/types';
import { Icon } from './Icon';

interface Props {
  media: Media[];
  index: number;
  onClose: () => void;
  onIndex: (index: number) => void;
}

export function MediaViewer({ media, index, onClose, onIndex }: Props) {
  const { t } = useI18n();
  const item = media[index];

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
      if (event.key === 'ArrowRight') onIndex((index + 1) % media.length);
      if (event.key === 'ArrowLeft') onIndex((index - 1 + media.length) % media.length);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [index, media.length, onClose, onIndex]);

  if (!item) return null;
  return createPortal(
    <div className="media-viewer" role="dialog" aria-modal="true" aria-label={t('viewStory')}>
      <button type="button" className="media-viewer__close icon-button" onClick={onClose} aria-label={t('close')}><Icon name="x" size={26} /></button>
      {media.length > 1 && (
        <>
          <button type="button" className="media-viewer__nav media-viewer__nav--left" onClick={() => onIndex((index - 1 + media.length) % media.length)} aria-label={t('back')}><Icon name="chevronLeft" size={30} /></button>
          <button type="button" className="media-viewer__nav media-viewer__nav--right" onClick={() => onIndex((index + 1) % media.length)} aria-label={t('next')}><Icon name="chevronRight" size={30} /></button>
        </>
      )}
      {item.kind === 'video'
        ? <video src={mediaUrl(item.url)} controls autoPlay playsInline />
        : <img src={mediaUrl(item.url)} alt="" />}
      {media.length > 1 && <div className="media-viewer__count">{index + 1} / {media.length}</div>}
    </div>,
    document.body
  );
}
