import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { Avatar } from '../components/Avatar';
import { Icon } from '../components/Icon';
import { Modal } from '../components/Modal';
import { EmptyState, Spinner } from '../components/States';
import { api, errorMessage, mediaUrl } from '../lib/api';
import { useAuth } from '../lib/auth';
import { useI18n } from '../lib/i18n';
import { useRealtime } from '../lib/realtime';
import { useToast } from '../lib/toast';
import type { Conversation, Message, UserPublic, WSEvent } from '../lib/types';
import { timeAgo } from '../lib/utils';
import { FormField } from '../components/FormField';
import { ReportModal } from '../components/ReportModal';

export function Chat() {
  const { t } = useI18n();
  const { user } = useAuth();
  const { toast } = useToast();
  const { subscribe } = useRealtime();
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeId, setActiveId] = useState<number | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [cursor, setCursor] = useState<number | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(false);
  const [text, setText] = useState('');
  const [typingUsers, setTypingUsers] = useState<number[]>([]);
  const [readAt, setReadAt] = useState<string | null>(null);
  const [newChatOpen, setNewChatOpen] = useState(false);
  const [membersOpen, setMembersOpen] = useState(false);
  const [reportId, setReportId] = useState<number | null>(null);
  const activeRef = useRef<number | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const typingTimer = useRef<number | undefined>(undefined);
  const lastTypingSent = useRef(0);
  activeRef.current = activeId;

  const refreshConversations = useCallback(async () => {
    try {
      const data = await api.get<{ items: Conversation[] }>('/chat/conversations');
      setConversations(data.items);
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
  }, [toast]);

  useEffect(() => { void refreshConversations(); }, [refreshConversations]);

  const openConversation = useCallback(async (id: number) => {
    setActiveId(id);
    setLoading(true);
    setMessages([]);
    setReadAt(null);
    try {
      const data = await api.get<{ items: Message[]; next_cursor: number | null; has_more: boolean }>(
        `/chat/conversations/${id}/messages?limit=40`);
      setMessages(data.items);
      setCursor(data.next_cursor);
      setHasMore(data.has_more);
      await api.post(`/chat/conversations/${id}/read`);
      await refreshConversations();
    } catch (err) {
      toast(errorMessage(err), 'error');
    } finally {
      setLoading(false);
    }
  }, [refreshConversations, toast]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ block: 'end' });
  }, [messages.length, typingUsers.length]);

  useEffect(() => subscribe((event: WSEvent) => {
    if (event.type === 'conversation.new') { void refreshConversations(); return; }
    const conversationId = event.conversation_id;
    if (!conversationId) return;
    if (event.type === 'message.new' && event.data) {
      const message = event.data as unknown as Message;
      if (conversationId === activeRef.current && message.id) {
        setMessages((list) => list.some((item) => item.id === message.id) ? list : [...list, message]);
        void api.post(`/chat/conversations/${conversationId}/read`).catch(() => undefined);
      }
      void refreshConversations();
    }
    if (event.type === 'typing' && event.data?.user_id && conversationId === activeRef.current) {
      const userId = Number(event.data.user_id);
      if (event.data.typing) {
        setTypingUsers((list) => list.includes(userId) ? list : [...list, userId]);
        window.clearTimeout(typingTimer.current);
        typingTimer.current = window.setTimeout(() => setTypingUsers((list) => list.filter((id) => id !== userId)), 3000);
      } else {
        setTypingUsers((list) => list.filter((id) => id !== userId));
      }
    }
    if (event.type === 'message.read' && conversationId === activeRef.current && event.data?.read_at) {
      setReadAt(String(event.data.read_at));
    }
  }), [subscribe, refreshConversations]);

  const signalTyping = async (typing: boolean) => {
    if (activeRef.current === null) return;
    try {
      await api.post(`/chat/conversations/${activeRef.current}/typing`, { typing });
    } catch {
      /* typing is best-effort */
    }
  };

  const send = async (event?: FormEvent, mediaId?: number) => {
    event?.preventDefault();
    if (activeId === null || (!text.trim() && !mediaId)) return;
    const body = text.trim();
    setText('');
    void signalTyping(false);
    try {
      const message = await api.post<Message>(`/chat/conversations/${activeId}/messages`, { body, media_id: mediaId ?? null });
      setMessages((list) => [...list, message]);
      await refreshConversations();
    } catch (err) {
      setText(body);
      toast(errorMessage(err), 'error');
    }
  };

  const upload = async (file: File) => {
    if (activeId === null) return;
    try {
      const form = new FormData();
      form.append('file', file);
      const media = await api.upload<{ id: number }>(`/chat/conversations/${activeId}/upload`, form);
      await send(undefined, media.id);
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
  };

  const loadEarlier = async () => {
    if (activeId === null || !cursor) return;
    try {
      const data = await api.get<{ items: Message[]; next_cursor: number | null; has_more: boolean }>(
        `/chat/conversations/${activeId}/messages?limit=40&cursor=${cursor}`);
      setMessages((list) => [...data.items, ...list]);
      setCursor(data.next_cursor);
      setHasMore(data.has_more);
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
  };

  const deleteMessage = async (id: number) => {
    try {
      await api.delete(`/chat/message/${id}`);
      setMessages((list) => list.filter((item) => item.id !== id));
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
  };

  const active = conversations.find((item) => item.id === activeId) ?? null;

  return (
    <div className="page chat-page">
      <div className="chat-layout">
        <aside className={`chat-list ${activeId ? 'chat-list--hidden' : ''}`}>
          <div className="chat-list__head">
            <h1>{t('conversations')}</h1>
            <button type="button" className="icon-button" onClick={() => setNewChatOpen(true)} aria-label={t('newChat')}><Icon name="plus" /></button>
          </div>
          {conversations.length === 0 ? <EmptyState title={t('noConversations')} icon="message" />
            : conversations.map((conv) => (
              <button type="button" key={conv.id} className={`chat-list__item ${activeId === conv.id ? 'is-active' : ''}`} onClick={() => void openConversation(conv.id)}>
                <Avatar user={conv.members.find((member) => member.id !== user?.id) ?? conv.members[0]} size={46} ring={conv.kind === 'group'} />
                <span className="chat-list__info">
                  <strong>{conv.name}</strong>
                  <small className="muted">{conv.last_message?.body || (conv.last_message?.media ? '📎' : t('noMessages'))}</small>
                </span>
                <span className="chat-list__meta">
                  <small className="muted">{timeAgo(conv.updated_at)}</small>
                  {conv.unread_count > 0 && <span className="badge-count">{conv.unread_count}</span>}
                </span>
              </button>
            ))}
        </aside>

        <section className={`chat-thread ${activeId ? 'chat-thread--visible' : ''}`}>
          {!active ? <EmptyState title={t('noConversations')} description={t('discover')} icon="message" /> : (
            <>
              <header className="chat-thread__head">
                <button type="button" className="icon-button chat-thread__back" onClick={() => setActiveId(null)} aria-label={t('back')}><Icon name="chevronLeft" /></button>
                <Avatar user={active.members.find((member) => member.id !== user?.id) ?? active.members[0]} size={38} />
                <div><strong>{active.name}</strong><small className="muted">{active.kind === 'group' ? `${active.member_ids.length} ${t('members').toLowerCase()}` : t('chat')}</small></div>
                <button type="button" className="icon-button chat-thread__members" onClick={() => setMembersOpen(true)} aria-label={t('members')}><Icon name="users" size={19} /></button>
              </header>
              <div className="chat-thread__messages">
                {loading ? <Spinner /> : (
                  <>
                    {hasMore && <button type="button" className="btn btn--ghost btn--sm" onClick={() => void loadEarlier()}>{t('viewAll')}</button>}
                    {messages.length === 0 && <EmptyState title={t('noMessages')} icon="message" />}
                    {messages.map((message) => (
                      <div key={message.id} className={`bubble ${message.mine ? 'bubble--mine' : ''}`}>
                        {!message.mine && <Avatar user={message.sender} size={28} />}
                        <div className="bubble__content">
                          {message.media && (message.media.kind === 'image'
                            ? <a href={mediaUrl(message.media.url)} target="_blank" rel="noreferrer"><img src={mediaUrl(message.media.url)} alt="" /></a>
                            : <a href={mediaUrl(message.media.url)} target="_blank" rel="noreferrer"><Icon name="download" size={15} /> {message.media.original_name || 'File'}</a>)}
                          {message.body && <p>{message.body}</p>}
                          <span className="bubble__meta">
                            {timeAgo(message.created_at)}
                            {message.mine && <>
                              {readAt && <span title="Read"> · {t('markRead')}</span>}
                              <button type="button" onClick={() => void deleteMessage(message.id)} aria-label={t('delete')}><Icon name="trash" size={12} /></button>
                              <button type="button" onClick={() => setReportId(message.id)} aria-label={t('report')}><Icon name="flag" size={12} /></button>
                            </>}
                          </span>
                        </div>
                      </div>
                    ))}
                    {typingUsers.length > 0 && <p className="typing-indicator">{t('typing')}</p>}
                    <div ref={bottomRef} />
                  </>
                )}
              </div>
              <form className="chat-composer" onSubmit={(event) => void send(event)}>
                <label className="icon-button chat-composer__attach" aria-label={t('attachMedia')}>
                  <Icon name="plus" size={20} />
                  <input type="file" hidden accept="image/*,application/pdf,text/plain" onChange={(event) => {
                    const file = event.target.files?.[0];
                    if (file) void upload(file);
                    event.target.value = '';
                  }} />
                </label>
                <input value={text} onChange={(event) => {
                  setText(event.target.value);
                  const now = Date.now();
                  if (event.target.value && now - lastTypingSent.current > 1500) {
                    lastTypingSent.current = now;
                    void signalTyping(true);
                  }
                }} placeholder={t('typeMessage')} aria-label={t('typeMessage')} />
                <button type="submit" className="icon-button chat-composer__send" aria-label={t('send')} disabled={!text.trim()}><Icon name="send" size={19} /></button>
              </form>
            </>
          )}
        </section>
      </div>

      <NewChatModal open={newChatOpen} onClose={() => setNewChatOpen(false)}
        onCreated={(conv) => { void refreshConversations().then(() => void openConversation(conv.id)); }} />
      {activeId !== null && <MembersModal open={membersOpen} onClose={() => setMembersOpen(false)} conversation={active} onChanged={() => void refreshConversations()} />}
      {reportId !== null && <ReportModal open onClose={() => setReportId(null)} targetType="message" targetId={reportId} />}
    </div>
  );
}

function NewChatModal({ open, onClose, onCreated }: { open: boolean; onClose: () => void; onCreated: (conv: Conversation) => void }) {
  const { t } = useI18n();
  const { toast } = useToast();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<UserPublic[]>([]);
  const [selected, setSelected] = useState<number[]>([]);
  const [kind, setKind] = useState<'direct' | 'group'>('direct');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);

  const search = async (event: FormEvent) => {
    event.preventDefault();
    if (!query.trim()) return;
    try {
      const data = await api.get<{ users?: UserPublic[] }>(`/search?q=${encodeURIComponent(query)}&type=users&limit=20`);
      setResults(data.users ?? []);
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
  };

  const create = async () => {
    setBusy(true);
    try {
      const conv = await api.post<Conversation>('/chat/conversations', { kind, participant_ids: selected, name });
      onCreated(conv);
      setSelected([]);
      setName('');
      setQuery('');
      onClose();
    } catch (err) {
      toast(errorMessage(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title={t('newChat')}>
      <div className="stack">
        <div className="segmented">
          <button type="button" className={kind === 'direct' ? 'is-active' : ''} onClick={() => setKind('direct')}>{t('newChat')}</button>
          <button type="button" className={kind === 'group' ? 'is-active' : ''} onClick={() => setKind('group')}>{t('groupChat')}</button>
        </div>
        {kind === 'group' && <FormField name="group-name" label={t('groupName')} value={name} onChange={(event) => setName(event.target.value)} />}
        <form className="row" onSubmit={(event) => void search(event)}>
          <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder={t('searchPlaceholder')} aria-label={t('search')} />
          <button type="submit" className="btn btn--ghost btn--sm">{t('search')}</button>
        </form>
        <div className="selectable-list">
          {results.map((person) => (
            <label key={person.id} className="selectable-row">
              <input type="checkbox" checked={selected.includes(person.id)} onChange={(event) => setSelected((list) =>
                event.target.checked ? [...list, person.id] : list.filter((id) => id !== person.id))} />
              <Avatar user={person} size={32} />
              <span><strong>{person.display_name}</strong><small className="muted">@{person.username}</small></span>
            </label>
          ))}
          {query && results.length === 0 && <p className="muted">{t('noResults')}</p>}
        </div>
        <div className="row row--end">
          <button type="button" className="btn btn--ghost" onClick={onClose}>{t('cancel')}</button>
          <button type="button" className="btn btn--primary" disabled={busy || selected.length === 0 || (kind === 'group' && (!name.trim() || selected.length < 2))} onClick={() => void create()}>{t('create')}</button>
        </div>
      </div>
    </Modal>
  );
}

function MembersModal({ open, onClose, conversation, onChanged }: {
  open: boolean; onClose: () => void; conversation: Conversation | null; onChanged: () => void;
}) {
  const { t } = useI18n();
  const { toast } = useToast();
  const { user } = useAuth();
  const [members, setMembers] = useState<UserPublic[]>([]);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<UserPublic[]>([]);

  useEffect(() => {
    if (!open || !conversation) return;
    void api.get<{ items: UserPublic[] }>(`/chat/conversations/${conversation.id}/members`)
      .then((data) => setMembers(data.items)).catch(() => undefined);
  }, [open, conversation]);

  const search = async (event: FormEvent) => {
    event.preventDefault();
    if (!query.trim()) return;
    try {
      const data = await api.get<{ users?: UserPublic[] }>(`/search?q=${encodeURIComponent(query)}&type=users&limit=10`);
      setResults(data.users ?? []);
    } catch (err) { toast(errorMessage(err), 'error'); }
  };

  const add = async (id: number) => {
    if (!conversation) return;
    try {
      await api.post(`/chat/conversations/${conversation.id}/members/${id}`);
      setResults([]);
      setQuery('');
      const data = await api.get<{ items: UserPublic[] }>(`/chat/conversations/${conversation.id}/members`);
      setMembers(data.items);
      onChanged();
    } catch (err) { toast(errorMessage(err), 'error'); }
  };

  const leave = async () => {
    if (!conversation || !window.confirm(t('leaveGroup'))) return;
    try {
      await api.delete(`/chat/conversations/${conversation.id}/members/me`);
      onClose();
      onChanged();
    } catch (err) { toast(errorMessage(err), 'error'); }
  };

  return (
    <Modal open={open} onClose={onClose} title={`${t('members')} (${members.length})`}>
      <div className="stack">
        {members.map((member) => <div key={member.id} className="user-row">
          <Avatar user={member} size={36} />
          <span><strong>{member.display_name}</strong><small className="muted">@{member.username}{member.id === user?.id ? ` · ${t('profile')}` : ''}</small></span>
        </div>)}
        {conversation?.kind === 'group' && (
          <>
            <form className="row" onSubmit={(event) => void search(event)}>
              <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder={t('addMember')} aria-label={t('addMember')} />
              <button type="submit" className="btn btn--ghost btn--sm">{t('search')}</button>
            </form>
            {results.filter((person) => !members.some((member) => member.id === person.id)).map((person) => (
              <button type="button" key={person.id} className="user-row user-row--button" onClick={() => void add(person.id)}>
                <Avatar user={person} size={34} /><span><strong>{person.display_name}</strong><small className="muted">@{person.username}</small></span>
                <Icon name="plus" size={17} />
              </button>
            ))}
            <button type="button" className="btn btn--ghost danger" onClick={() => void leave()}>{t('leaveGroup')}</button>
          </>
        )}
      </div>
    </Modal>
  );
}
