import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Layout } from './components/Layout';
import { ProtectedRoute } from './components/ProtectedRoute';
import { AuthProvider } from './lib/auth';
import { I18nProvider } from './lib/i18n';
import { RealtimeProvider } from './lib/realtime';
import { ThemeProvider } from './lib/theme';
import { ToastProvider } from './lib/toast';
import { Admin } from './pages/Admin';
import { Chat } from './pages/Chat';
import { Communities } from './pages/Communities';
import { CommunityDetail } from './pages/CommunityDetail';
import { Explore } from './pages/Explore';
import { ForgotPassword } from './pages/ForgotPassword';
import { Home } from './pages/Home';
import { Login } from './pages/Login';
import { Notifications } from './pages/Notifications';
import { Profile } from './pages/Profile';
import { Register } from './pages/Register';
import { Reels } from './pages/Reels';
import { ResetPassword } from './pages/ResetPassword';
import { Search } from './pages/Search';
import { Settings } from './pages/Settings';
import { Stories } from './pages/Stories';
import { VerifyEmail } from './pages/VerifyEmail';
import { VideoWatch } from './pages/VideoWatch';
import { Videos } from './pages/Videos';

const guarded = (element: React.ReactNode, adminOnly = false) => (
  <ProtectedRoute adminOnly={adminOnly}>{element}</ProtectedRoute>
);

export default function App() {
  return (
    <I18nProvider>
      <ThemeProvider>
        <ToastProvider>
          <AuthProvider>
            <RealtimeProvider>
              <BrowserRouter>
                <Routes>
                  <Route element={<Layout />}>
                    <Route path="/login" element={<Login />} />
                    <Route path="/register" element={<Register />} />
                    <Route path="/verify-email" element={<VerifyEmail />} />
                    <Route path="/forgot-password" element={<ForgotPassword />} />
                    <Route path="/reset-password" element={<ResetPassword />} />
                    <Route path="/" element={guarded(<Home />)} />
                    <Route path="/profile/:username" element={guarded(<Profile />)} />
                    <Route path="/stories" element={guarded(<Stories />)} />
                    <Route path="/reels" element={guarded(<Reels />)} />
                    <Route path="/videos" element={guarded(<Videos />)} />
                    <Route path="/videos/:id" element={guarded(<VideoWatch />)} />
                    <Route path="/chat" element={guarded(<Chat />)} />
                    <Route path="/notifications" element={guarded(<Notifications />)} />
                    <Route path="/search" element={guarded(<Search />)} />
                    <Route path="/explore" element={guarded(<Explore />)} />
                    <Route path="/communities" element={guarded(<Communities />)} />
                    <Route path="/communities/:slug" element={guarded(<CommunityDetail />)} />
                    <Route path="/admin" element={guarded(<Admin />, true)} />
                    <Route path="/settings" element={guarded(<Settings />)} />
                    <Route path="*" element={<Navigate to="/" replace />} />
                  </Route>
                </Routes>
              </BrowserRouter>
            </RealtimeProvider>
          </AuthProvider>
        </ToastProvider>
      </ThemeProvider>
    </I18nProvider>
  );
}
