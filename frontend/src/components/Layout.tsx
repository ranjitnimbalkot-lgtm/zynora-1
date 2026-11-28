import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '../lib/auth';
import { languageOptions, useI18n, type Language } from '../lib/i18n';
import { useRealtime } from '../lib/realtime';
import { useTheme, type Theme } from '../lib/theme';
import { Avatar } from './Avatar';
import { Brand } from './Brand';
import { Icon } from './Icon';

type NavItem = { to: string; label: string; icon: string };

export function Layout() {
  const { user, logout } = useAuth();
  const { t, lang, setLang } = useI18n();
  const { theme, toggleTheme, setTheme } = useTheme();
  const { unread, connected } = useRealtime();
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const syncedPrefs = useRef('');

  useEffect(() => {
    if (!user) return;
    const key = `${user.id}:${user.language}:${user.theme}`;
    if (syncedPrefs.current === key) return;
    syncedPrefs.current = key;
    if (user.language) setLang(user.language as Language);
    if (user.theme === 'dark' || user.theme === 'light') setTheme(user.theme as Theme);
  }, [user?.id, user?.language, user?.theme, setLang, setTheme]);

  const mainNav: NavItem[] = [
    { to: '/', label: t('home'), icon: 'home' },
    { to: '/explore', label: t('explore'), icon: 'compass' },
    { to: '/search', label: t('search'), icon: 'search' },
    { to: '/stories', label: t('stories'), icon: 'sparkles' },
    { to: '/reels', label: t('reels'), icon: 'film' },
    { to: '/videos', label: t('videos'), icon: 'video' },
    { to: '/communities', label: t('communities'), icon: 'users' },
    { to: '/chat', label: t('chat'), icon: 'message' },
    { to: '/notifications', label: t('notifications'), icon: 'bell' },
    { to: '/profile/' + (user?.username ?? ''), label: t('profile'), icon: 'user' },
    { to: '/settings', label: t('settings'), icon: 'settings' },
  ];
  const nav = user ? mainNav : mainNav.filter((item) => ['/', '/explore', '/search', '/videos', '/communities'].includes(item.to));
  const bottomNav: NavItem[] = user
    ? [mainNav[0], mainNav[1], mainNav[4], mainNav[7], mainNav[9]]
    : [mainNav[0], mainNav[1], mainNav[2]];

  const onSearch = (event: FormEvent) => {
    event.preventDefault();
    const value = query.trim();
    if (value) navigate(`/search?q=${encodeURIComponent(value)}`);
  };

  return (
    <div className="app-shell">
      <header className="topbar">
        <Link to="/" className="topbar__brand" aria-label="Zynora home"><Brand /></Link>
        <form className="topbar__search" onSubmit={onSearch} role="search">
          <Icon name="search" size={18} />
          <input type="search" value={query} onChange={(event) => setQuery(event.target.value)}
            placeholder={t('searchPlaceholder')} aria-label={t('search')} />
        </form>
        <div className="topbar__actions">
          {user && <span className={`connection ${connected ? 'connection--on' : ''}`}
            title={connected ? t('connected') : t('connectionLost')} aria-label={connected ? t('connected') : t('connectionLost')} />}
          <label className="visually-hidden" htmlFor="language-select">{t('language')}</label>
          <select id="language-select" className="topbar__select" value={lang}
            onChange={(event) => setLang(event.target.value as Language)} aria-label={t('language')}>
            {languageOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
          </select>
          <button type="button" className="icon-button" onClick={toggleTheme}
            aria-label={theme === 'dark' ? t('light') : t('dark')} title={theme === 'dark' ? t('light') : t('dark')}>
            <Icon name={theme === 'dark' ? 'sparkles' : 'mute'} size={18} />
          </button>
          {user ? (
            <>
              <Link to="/notifications" className="icon-button topbar__bell" aria-label={`${t('notifications')} (${unread} ${t('unread')})`}>
                <Icon name="bell" size={19} />
                {unread > 0 && <span className="badge-count">{unread > 99 ? '99+' : unread}</span>}
              </Link>
              <Link to={`/profile/${user.username}`} className="topbar__avatar" aria-label={t('profile')}>
                <Avatar user={user} size={34} />
              </Link>
            </>
          ) : (
            <>
              <Link className="btn btn--ghost btn--sm" to="/login">{t('login')}</Link>
              <Link className="btn btn--primary btn--sm" to="/register">{t('register')}</Link>
            </>
          )}
        </div>
      </header>

      <div className="app-body">
        <aside className="sidebar" aria-label="Main navigation">
          <div className="sidebar__brand"><Brand /></div>
          <nav className="sidebar__nav">
            {nav.map((item) => (
              <NavLink key={item.to} to={item.to} end={item.to === '/'} className={({ isActive }) => `nav-link ${isActive ? 'nav-link--active' : ''}`}>
                <Icon name={item.icon} size={20} />
                <span>{item.label}</span>
                {item.to === '/notifications' && unread > 0 && <span className="nav-link__badge">{unread}</span>}
              </NavLink>
            ))}
            {user?.is_admin && <NavLink to="/admin" className={({ isActive }) => `nav-link ${isActive ? 'nav-link--active' : ''}`}>
              <Icon name="shield" size={20} /><span>{t('admin')}</span>
            </NavLink>}
          </nav>
          {user && (
            <div className="sidebar__footer">
              <Link to={`/profile/${user.username}`} className="sidebar__me">
                <Avatar user={user} size={36} />
                <span><strong>{user.display_name}</strong><small>@{user.username}</small></span>
              </Link>
              <button type="button" className="nav-link nav-link--button" onClick={() => void logout()}>
                <Icon name="logout" size={19} /><span>{t('logout')}</span>
              </button>
            </div>
          )}
        </aside>

        <main className="main-content" id="main-content">
          <Outlet />
        </main>
      </div>

      <nav className="bottom-nav" aria-label="Mobile navigation">
        {bottomNav.map((item) => (
          <NavLink key={item.to} to={item.to} end={item.to === '/'} className={({ isActive }) => `bottom-nav__item ${isActive ? 'bottom-nav__item--active' : ''}`}>
            <Icon name={item.icon} size={21} />
            <span>{item.label}</span>
            {item.to === '/notifications' && unread > 0 && <span className="nav-link__badge">{unread}</span>}
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
