import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { BrandMark } from '../components/Brand';
import { useI18n } from '../lib/i18n';

export function AuthLayout({ title, subtitle, children, footer }: { title: string; subtitle: string; children: ReactNode; footer?: ReactNode }) {
  const { t } = useI18n();
  return (
    <div className="auth-page">
      <div className="auth-visual">
        <BrandMark size={62} />
        <h1>{t('welcome')}</h1>
        <p>{t('welcomeSub')}</p>
        <div className="auth-visual__orbits" aria-hidden="true"><span /><span /><span /></div>
      </div>
      <div className="auth-card card">
        <h2>{title}</h2>
        <p className="muted">{subtitle}</p>
        {children}
        {footer && <div className="auth-card__footer">{footer}</div>}
        <Link to="/" className="auth-card__home">← {t('home')}</Link>
      </div>
    </div>
  );
}
