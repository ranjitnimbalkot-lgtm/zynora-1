import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Icon } from '../components/Icon';
import { InfiniteList } from '../components/InfiniteList';
import { Modal } from '../components/Modal';
import { EmptyState } from '../components/States';
import { VideoCard } from '../components/VideoCard';
import { api, errorMessage } from '../lib/api';
import { useI18n } from '../lib/i18n';
import { useToast } from '../lib/toast';
import type { Paginated, Video } from '../lib/types';
import { FormField } from '../components/FormField';

export function Videos() {
  const { t } = useI18n();
  const { toast } = useToast();
  const [categories, setCategories] = useState<string[]>([]);
  const [category, setCategory] = useState<string | null>(null);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [reload, setReload] = useState(0);
  const [form, setForm] = useState({ title: '', description: '', category: 'general' });
  const [file, setFile] = useState<File | null>(null);
  const [thumbnail, setThumbnail] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void api.get<{ items: string[] }>('/videos/categories').then((data) => setCategories(data.items)).catch(() => undefined);
  }, [reload]);

  const fetchVideos = useCallback((cursor: number | null, signal?: AbortSignal) =>
    api.get<Paginated<Video>>(`/videos?kind=long&limit=20${category ? `&category=${encodeURIComponent(category)}` : ''}${cursor ? `&cursor=${cursor}` : ''}`, signal), [category]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!file) return;
    setBusy(true);
    const data = new FormData();
    data.append('file', file);
    data.append('kind', 'long');
    data.append('title', form.title);
    data.append('description', form.description);
    data.append('category', form.category);
    if (thumbnail) data.append('thumbnail', thumbnail);
    try {
      await api.upload('/videos/upload', data);
      setUploadOpen(false);
      setFile(null);
      setThumbnail(null);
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
    <div className="page">
      <div className="page-heading">
        <div><h1>{t('videos')}</h1><p className="muted">{t('discover')}</p></div>
        <button type="button" className="btn btn--primary" onClick={() => setUploadOpen(true)}><Icon name="plus" size={17} />{t('uploadVideo')}</button>
      </div>
      <div className="chips-row">
        <button type="button" className={`chip ${category === null ? 'chip--active' : ''}`} onClick={() => setCategory(null)}>{t('all')}</button>
        {categories.map((item) => <button type="button" key={item} className={`chip ${category === item ? 'chip--active' : ''}`} onClick={() => setCategory(item)}>{item}</button>)}
      </div>
      <div className="video-grid">
        <InfiniteList<Video> fetchPage={fetchVideos} resetKey={`videos-${category}-${reload}`} keyOf={(video) => video.id}
          renderItem={(video) => <VideoCard video={video} />}
          empty={<EmptyState title={t('noVideos')} icon="video" />} />
      </div>
      <Modal open={uploadOpen} onClose={() => setUploadOpen(false)} title={t('uploadVideo')}>
        <form className="stack" onSubmit={(event) => void submit(event)}>
          <div className="form-field"><label htmlFor="video-file">Video</label>
            <input id="video-file" type="file" accept="video/*" onChange={(event) => setFile(event.target.files?.[0] ?? null)} required />
          </div>
          <div className="form-field"><label htmlFor="video-thumb">{t('coverPhoto')}</label>
            <input id="video-thumb" type="file" accept="image/*" onChange={(event) => setThumbnail(event.target.files?.[0] ?? null)} />
          </div>
          <FormField name="video-title" label={t('title')} value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} />
          <FormField name="video-description" label={t('description')} multiline value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} />
          <FormField name="video-category" label={t('categories')} value={form.category} onChange={(event) => setForm({ ...form, category: event.target.value })} />
          <div className="row row--end">
            <button type="button" className="btn btn--ghost" onClick={() => setUploadOpen(false)}>{t('cancel')}</button>
            <button type="submit" className="btn btn--primary" disabled={busy || !file}>{t('upload')}</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
