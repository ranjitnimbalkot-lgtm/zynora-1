import { useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ErrorText, FormField } from '../components/FormField';
import { api, errorMessage } from '../lib/api';
import { useI18n } from '../lib/i18n';
import { AuthLayout } from './AuthLayout';

export function VerifyEmail() {
  const { t } = useI18n();
  const [params] = useSearchParams();
  const [token, setToken] = useState(params.get('token') ?? '');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    setBusy(true);
    try {
      const data = await api.post<{ message: string }>('/auth/verify-email', { token });
      setMessage(data.message);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthLayout title={t('verifyEmail')} subtitle={t('verificationToken')} footer={<Link to="/login">{t('login')}</Link>}>
      {message ? <div className="notice notice--success">{message}</div> : (
        <form className="stack" onSubmit={(event) => void submit(event)}>
          <FormField name="verify-token" label={t('verificationToken')} value={token} required
            onChange={(event) => setToken(event.target.value)} />
          <ErrorText>{error}</ErrorText>
          <button type="submit" className="btn btn--primary btn--block" disabled={busy}>{busy ? t('loading') : t('submit')}</button>
        </form>
      )}
    </AuthLayout>
  );
}
