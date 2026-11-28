# Zynora Frontend

A React + TypeScript + Vite single-page app for the Zynora social platform. It talks to the existing FastAPI backend at `/api/v1` and serves media from `/media/...`.

## Requirements

- Node.js 18+
- npm 9+
- The Zynora backend running on `http://localhost:8000`

## Commands

```bash
cd zynora/frontend
npm install
npm run dev        # http://localhost:5173
npm run typecheck  # tsc --noEmit
npm run build      # typecheck + production build into dist/
npm run preview    # preview the production build
```

The dev server and preview server proxy `/api` (including WebSockets) and `/media` to `http://localhost:8000`. Change the `backend` constant in `vite.config.ts` if the API lives elsewhere.

## Features

- Bearer auth with access/refresh tokens persisted in `localStorage`; one automatic refresh retry on `401`.
- Real-time chat, typing indicators, read receipts, and notifications over `/api/v1/ws?token=<access_token>`.
- Posts, stories, reels, videos, communities, search, explore, chat, notifications, profiles, admin moderation, and settings — all backed by real API calls.
- Infinite scrolling via `next_cursor` / `has_more`, optimistic where safe, with loading, error, and empty states.
- English, Hindi, and Hinglish translations with a persisted language switcher.
- Persisted light/dark theme using `data-theme`.
- Responsive custom CSS with no UI or CSS frameworks.
- Installable PWA with manifest, service worker, maskable icons, and theme metadata.

## Project structure

```
public/            PWA manifest, service worker, app icons
src/lib/           API wrapper, types, auth, i18n, theme, toast, realtime helpers
src/components/    Reusable UI and app shell
src/pages/         Route pages
src/App.tsx        Routes and provider composition
src/main.tsx       Entry point and service worker registration
src/styles.css     Design system and responsive styles
```

## Notes

- Uploads use `multipart/form-data` with the exact backend field names (`files`, `file`, `thumbnail`).
- Media URLs are same-origin `/media/...`; absolute URLs are passed through unchanged.
- The service worker caches only the app shell. API and media requests always go to the network.
