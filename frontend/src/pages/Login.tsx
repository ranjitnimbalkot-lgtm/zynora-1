import { useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ErrorText, FormField } from '../components/FormField';
import { Icon } from '../components/Icon';
import { Spinner } from '../components/States';
import { useAuth } from '../lib/auth';
import { errorMessage } from '../lib/api';
import { useI18n } from '../lib/i18n';
import { AuthLayout } from './AuthLayout';

export function Login() {
  const { t } = useI18n();
  const { login, user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  if (user) return <Spinner />;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    setBusy(true);
    try {
      await login(identifier.trim(), password);
      const from = (location.state as { from?: string } | null)?.from ?? '/';
      navigate(from, { replace: true });
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthLayout title={t('signInSub')} subtitle={t('tagline')} footer={<>{t('noAccount')} <Link to="/register">{t('register')}</Link></>}>
      <form className="stack" onSubmit={(event) => void submit(event)}>
        <FormField name="identifier" label={t('email')} autoComplete="username" value={identifier}
          onChange={(event) => setIdentifier(event.target.value)} required />
        <div className="password-field">
          <FormField name="password" label={t('password')} type={showPassword ? 'text' : 'password'} autoComplete="current-password"
            value={password} onChange={(event) => setPassword(event.target.value)} required />
          <button type="button" className="icon-button password-field__toggle" onClick={() => setShowPassword((value) => !value)}
            aria-label={showPassword ? 'Hide password' : 'Show password'}><Icon name={showPassword ? 'eyeOff' : 'eye'} size={18} /></button>
        </div>
        <Link className="small link" to="/forgot-password">{t('forgotPassword')}</Link>
        <ErrorText>{error}</ErrorText>
        <button type="submit" className="btn btn--primary btn--block" disabled={busy}>{busy ? t('loading') : t('login')}</button>
      </form>
      <div className="auth-links">
        <Link to="/verify-email">{t('verifyEmail')}</Link>
        <Link to="/reset-password">{t('newPassword')}</Link>
      </div>
    </AuthLayout>
  );
}
