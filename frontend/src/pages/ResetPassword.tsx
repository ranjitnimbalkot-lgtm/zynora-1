import { useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ErrorText, FormField } from '../components/FormField';
import { api, errorMessage } from '../lib/api';
import { useI18n } from '../lib/i18n';
import { AuthLayout } from './AuthLayout';

interface ResetResponse {
  message: string;
}

export function ResetPassword() {
  const { t } = useI18n();
  const [params] = useSearchParams();
  const [token, setToken] = useState(params.get('token') ?? '');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (password !== confirm) { setError(t('confirmPassword')); return; }
    setError('');
    setBusy(true);
    try {
      const data = await api.post<ResetResponse>('/auth/reset-password', { token, new_password: password });
      setMessage(data.message);
      setPassword('');
      setConfirm('');
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthLayout title={t('newPassword')} subtitle={t('tagline')} footer={<Link to="/login">{t('login')}</Link>}>
      {message ? (
        <div className="notice notice--success stack">
          <p>{message}</p>
          <Link className="btn btn--primary" to="/login">{t('login')}</Link>
        </div>
      ) : (
        <form className="stack" onSubmit={(event) => void submit(event)}>
          <FormField name="reset-token" label={t('resetToken')} value={token} required
            onChange={(event) => setToken(event.target.value)} />
          <FormField name="new-password" label={t('newPassword')} type="password" value={password} autoComplete="new-password" required
            onChange={(event) => setPassword(event.target.value)} />
          <FormField name="confirm-password" label={t('confirmPassword')} type="password" value={confirm} autoComplete="new-password" required
            onChange={(event) => setConfirm(event.target.value)} />
          <ErrorText>{error}</ErrorText>
          <button type="submit" className="btn btn--primary btn--block" disabled={busy}>
            {busy ? t('loading') : t('submit')}
          </button>
        </form>
      )}
    </AuthLayout>
  );
}
