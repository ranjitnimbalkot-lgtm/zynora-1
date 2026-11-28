import { useCallback, useState, type FormEvent } from 'react';
import { Icon } from '../components/Icon';
import { InfiniteList } from '../components/InfiniteList';
import { Modal } from '../components/Modal';
import { EmptyState } from '../components/States';
import { ReelCard } from '../components/VideoCard';
import { api, errorMessage } from '../lib/api';
import { useI18n } from '../lib/i18n';
import { useToast } from '../lib/toast';
import type { Paginated, Video } from '../lib/types';
import { FormField } from '../components/FormField';

export function Reels() {
  const { t } = useI18n();
  const { toast } = useToast();
  const [uploadOpen, setUploadOpen] = useState(false);
  const [reload, setReload] = useState(0);
  const [form, setForm] = useState({ title: '', description: '', category: 'general' });
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);

  const fetchReels = useCallback((cursor: number | null, signal?: AbortSignal) =>
    api.get<Paginated<Video>>(`/videos?kind=short&limit=12${cursor ? `&cursor=${cursor}` : ''}`, signal), []);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!file) return;
    setBusy(true);
    const data = new FormData();
    data.append('file', file);
    data.append('kind', 'short');
    data.append('title', form.title);
    data.append('description', form.description);
    data.append('category', form.category);
    try {
      await api.upload('/videos/upload', data);
      setUploadOpen(false);
      setFile(null);
      setForm({ title: '', description: '', category: 'general' });
      setReload((value) => value + 1);
      toast(t('uploadVideo'), 'success');
    } catch (err) {
      toast(errorMessage(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="page reels-page">
      <div className="page-heading">
        <div><h1>{t('reels')}</h1><p className="muted">{t('discover')}</p></div>
        <button type="button" className="btn btn--primary" onClick={() => setUploadOpen(true)}><Icon name="plus" size={17} />{t('uploadVideo')}</button>
      </div>
      <div className="reel-feed">
        <InfiniteList<Video> fetchPage={fetchReels} resetKey={`reels-${reload}`} keyOf={(video) => video.id}
          renderItem={(video) => <ReelCard video={video} onDelete={() => setReload((value) => value + 1)} />}
          empty={<EmptyState title={t('noVideos')} icon="film" />} autoLoad />
      </div>
      <Modal open={uploadOpen} onClose={() => setUploadOpen(false)} title={t('uploadVideo')}>
        <form className="stack" onSubmit={(event) => void submit(event)}>
          <div className="form-field"><label htmlFor="reel-file">Video</label>
            <input id="reel-file" type="file" accept="video/*" onChange={(event) => setFile(event.target.files?.[0] ?? null)} required />
          </div>
          <FormField name="reel-title" label={t('title')} value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} />
          <FormField name="reel-description" label={t('description')} multiline value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} />
          <FormField name="reel-category" label={t('categories')} value={form.category} onChange={(event) => setForm({ ...form, category: event.target.value })} />
          <div className="row row--end">
            <button type="button" className="btn btn--ghost" onClick={() => setUploadOpen(false)}>{t('cancel')}</button>
            <button type="submit" className="btn btn--primary" disabled={busy || !file}>{t('upload')}</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
