import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { ErrorText, FormField } from '../components/FormField';
import { api, errorMessage } from '../lib/api';
import { useI18n } from '../lib/i18n';
import { AuthLayout } from './AuthLayout';

interface RegisterResponse {
  message: string;
  development_verification_token?: string;
  verification_token?: string;
}

export function Register() {
  const { t } = useI18n();
  const [form, setForm] = useState({ email: '', username: '', display_name: '', password: '' });
  const [error, setError] = useState('');
  const [token, setToken] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    setBusy(true);
    try {
      const data = await api.post<RegisterResponse>('/auth/register', form,);
      setToken(data.development_verification_token ?? data.verification_token ?? '');
      setForm({ email: '', username: '', display_name: '', password: '' });
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthLayout title={t('registerSub')} subtitle={t('tagline')} footer={<>{t('haveAccount')} <Link to="/login">{t('login')}</Link></>}>
      {token ? (
        <div className="notice notice--success stack">
          <p>{t('verificationToken')}: <code>{token}</code></p>
          <Link className="btn btn--primary" to={`/verify-email?token=${encodeURIComponent(token)}`}>{t('verifyEmail')}</Link>
        </div>
      ) : (
        <form className="stack" onSubmit={(event) => void submit(event)}>
          <FormField name="display_name" label={t('displayName')} value={form.display_name}
            onChange={(event) => setForm({ ...form, display_name: event.target.value })} />
          <FormField name="username" label={t('username')} value={form.username} autoComplete="username" required
            onChange={(event) => setForm({ ...form, username: event.target.value })} />
          <FormField name="email" label={t('email')} type="email" value={form.email} autoComplete="email" required
            onChange={(event) => setForm({ ...form, email: event.target.value })} />
          <FormField name="password" label={t('password')} type="password" value={form.password} autoComplete="new-password" required
            hint="At least 8 characters with letters and numbers"
            onChange={(event) => setForm({ ...form, password: event.target.value })} />
          <ErrorText>{error}</ErrorText>
          <button type="submit" className="btn btn--primary btn--block" disabled={busy}>{busy ? t('loading') : t('register')}</button>
        </form>
      )}
    </AuthLayout>
  );
}
