import type { ReactNode } from 'react';
import { useI18n } from '../lib/i18n';
import { Icon } from './Icon';

export function Spinner({ label }: { label?: string }) {
  const { t } = useI18n();
  return (
    <div className="spinner-wrap" role="status" aria-label={label ?? t('loading')}>
      <span className="spinner" aria-hidden="true" />
    </div>
  );
}

export function Skeleton({ height = 16, width = '100%', radius = 8 }: { height?: number; width?: string | number; radius?: number }) {
  return <span className="skeleton" style={{ height, width, borderRadius: radius }} aria-hidden="true" />;
}

export function PostSkeleton() {
  return (
    <div className="card post-skeleton" aria-hidden="true">
      <div className="post-skeleton__head"><Skeleton width={44} height={44} radius={22} />
        <div className="stack"><Skeleton width={140} /><Skeleton width={90} height={11} /></div></div>
      <Skeleton width="92%" /><Skeleton width="70%" />
      <Skeleton height={180} radius={12} />
    </div>
  );
}

export function EmptyState({ title, description, action, icon = 'sparkles' }:
  { title: string; description?: string; action?: ReactNode; icon?: string }) {
  return (
    <div className="empty-state">
      <span className="empty-state__icon"><Icon name={icon} size={28} /></span>
      <h3>{title}</h3>
      {description && <p>{description}</p>}
      {action}
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  const { t } = useI18n();
  return (
    <div className="empty-state empty-state--error" role="alert">
      <span className="empty-state__icon"><Icon name="refresh" size={26} /></span>
      <h3>{t('errorTitle')}</h3>
      <p>{message}</p>
      {onRetry && <button type="button" className="btn btn--primary" onClick={onRetry}>{t('retry')}</button>}
    </div>
  );
}
