import { useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ErrorText, FormField } from '../components/FormField';
import { api, errorMessage } from '../lib/api';
import { useI18n } from '../lib/i18n';
import { AuthLayout } from './AuthLayout'; 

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
const data = await api.post<{ message: string }>('/auth/reset-password', { token, new_password: password });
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

);
}
