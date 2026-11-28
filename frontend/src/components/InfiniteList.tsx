import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { errorMessage } from '../lib/api';
import { useI18n } from '../lib/i18n';
import type { Paginated } from '../lib/types';
import { ErrorState, Spinner } from './States';

interface InfiniteListProps<T> {
  fetchPage: (cursor: number | null, signal?: AbortSignal) => Promise<Paginated<T>>;
  renderItem: (item: T, index: number) => ReactNode;
  keyOf: (item: T) => number | string;
  resetKey?: string | number;
  empty?: ReactNode;
  className?: string;
  autoLoad?: boolean;
}

export function InfiniteList<T>({ fetchPage, renderItem, keyOf, resetKey = '', empty, className = '', autoLoad = true }: InfiniteListProps<T>) {
  const { t } = useI18n();
  const [items, setItems] = useState<T[]>([]);
  const [cursor, setCursor] = useState<number | null>(null);
  const [hasMore, setHasMore] = useState(true);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const fetchRef = useRef(fetchPage);
  fetchRef.current = fetchPage;
  const busy = useRef(false);
  const requestId = useRef(0);
  const cursorRef = useRef<number | null>(null);
  const sentinel = useRef<HTMLDivElement | null>(null);
  const loadRef = useRef<() => void>(() => undefined);

  const load = useCallback(async (reset: boolean) => {
    if (busy.current && !reset) return;
    busy.current = true;
    const id = reset ? ++requestId.current : requestId.current;
    if (reset) {
      setItems([]);
      setCursor(null);
      cursorRef.current = null;
      setHasMore(true);
      setError(null);
    }
    setLoading(true);
    try {
      const page = await fetchRef.current(reset ? null : cursorRef.current);
      if (id !== requestId.current) return;
      setItems((current) => reset ? (page.items ?? []) : [...current, ...(page.items ?? [])]);
      const next = page.next_cursor ?? null;
      cursorRef.current = next;
      setCursor(next);
      setHasMore(page.has_more ?? !!next);
    } catch (err) {
      if (id === requestId.current) setError(errorMessage(err));
    } finally {
      if (id === requestId.current) setLoading(false);
      busy.current = false;
    }
  }, []);

  useEffect(() => {
    void load(true);
  }, [resetKey, load]);

  loadRef.current = () => { void load(false); };

  useEffect(() => {
    const node = sentinel.current;
    if (!node || !autoLoad || !hasMore || loading || error || items.length === 0) return;
    const observer = new IntersectionObserver((entries) => {
      if (entries[0]?.isIntersecting) loadRef.current();
    }, { rootMargin: '400px' });
    observer.observe(node);
    return () => observer.disconnect();
  }, [autoLoad, hasMore, loading, error, items.length]);

  return (
    <div className={className}>
      {items.map((item, index) => <div key={keyOf(item)}>{renderItem(item, index)}</div>)}
      {error && <ErrorState message={error} onRetry={() => void load(false)} />}
      {loading && (items.length === 0
        ? <div className="center-pad"><Spinner /></div>
        : <div className="center-pad"><span className="spinner spinner--small" aria-label={t('loading')} /></div>)}
      {!loading && !error && items.length === 0 && empty}
      {hasMore && !loading && !error && (
        <div className="load-more" ref={sentinel}>
          {!autoLoad && <button type="button" className="btn btn--ghost" onClick={() => load(false)}>{t('viewAll')}</button>}
        </div>
      )}
    </div>
  );
}
