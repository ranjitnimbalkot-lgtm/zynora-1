import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { ErrorText, FormField } from '../components/FormField';
import { api, errorMessage } from '../lib/api';
import { useI18n } from '../lib/i18n';
import { AuthLayout } from './AuthLayout';

interface ForgotResponse {
  message: string;
  development_reset_token?: string;
}

export function ForgotPassword() {
  const { t } = useI18n();
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [token, setToken] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    setBusy(true);
    try {
      const data = await api.post<ForgotResponse>('/auth/forgot-password', { token: email.trim() });
      setMessage(data.message);
      setToken(data.development_reset_token ?? '');
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthLayout title={t('forgotPassword')} subtitle={t('tagline')} footer={<Link to="/login">{t('login')}</Link>}>
      {message ? (
        <div className="notice notice--success stack">
          <p>{message}</p>
          {token && (
            <>
              <p>{t('resetToken')}: <code>{token}</code></p>
              <Link className="btn btn--primary" to={`/reset-password?token=${encodeURIComponent(token)}`}>{t('newPassword')}</Link>
            </>
          )}
        </div>
      ) : (
        <form className="stack" onSubmit={(event) => void submit(event)}>
          <FormField name="email" label={t('email')} type="email" value={email} autoComplete="email" required
            onChange={(event) => setEmail(event.target.value)} />
          <ErrorText>{error}</ErrorText>
          <button type="submit" className="btn btn--primary btn--block" disabled={busy}>
            {busy ? t('loading') : t('submit')}
          </button>
        </form>
      )}
    </AuthLayout>
  );
}
