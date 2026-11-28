import { useState } from 'react';
import { api, errorMessage } from '../lib/api';
import { useI18n } from '../lib/i18n';
import { useToast } from '../lib/toast';
import type { ReportIn } from '../lib/report-types';
import { FormField } from './FormField';
import { Modal } from './Modal';

const reasons = ['spam', 'harassment', 'hate', 'other'];

export function ReportModal({ open, onClose, targetType, targetId }:
  { open: boolean; onClose: () => void; targetType: ReportIn['target_type']; targetId: number }) {
  const { t } = useI18n();
  const { toast } = useToast();
  const [reason, setReason] = useState('spam');
  const [details, setDetails] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    try {
      await api.post('/reports', { target_type: targetType, target_id: targetId, reason, details } as ReportIn);
      toast(t('reportSubmitted'), 'success');
      onClose();
    } catch (err) {
      toast(errorMessage(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title={t('report')}>
      <form className="stack" onSubmit={(event) => void submit(event)}>
        <div className="form-field">
          <label htmlFor="report-reason">{t('reason')}</label>
          <select id="report-reason" value={reason} onChange={(event) => setReason(event.target.value)}>
            {reasons.map((item) => <option key={item} value={item}>{t(item)}</option>)}
          </select>
        </div>
        <FormField name="details" label={t('details')} multiline value={details} onChange={(event) => setDetails(event.target.value)} />
        <div className="row row--end">
          <button type="button" className="btn btn--ghost" onClick={onClose}>{t('cancel')}</button>
          <button type="submit" className="btn btn--danger" disabled={busy}>{t('submit')}</button>
        </div>
      </form>
    </Modal>
  );
}
