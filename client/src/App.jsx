import IdleSessionGuard from './components/IdleSessionGuard.jsx';

import { useEffect } from "react";
import { BrowserRouter, Routes, Route, Navigate, useLocation, useNavigate } from "react-router-dom";
import OfflinePosSync from './components/OfflinePosSync.jsx';
import GlobalStatus from './components/GlobalStatus.jsx';
import LandingPage from './pages/public/LandingPage';
import FeaturesPage from './pages/public/FeaturesPage';
import LoginPage from './pages/auth/Login';
import RegisterInvite from './pages/auth/RegisterInvite';
import ForgotPassword from './pages/auth/ForgotPassword';

// Owner imports
import OwnerDashboard from './pages/app/dashboard/Dashboard';
import OwnerInventory from './pages/app/inventory/InventoryLayout';
import OwnerSales from './pages/app/sales/SalesLayout';
import OwnerUserManagement from './pages/app/users/UserManagement';
import OwnerSettings from './pages/app/settings/Settings';
import Notifications from './pages/app/notifications/Notifications';
import SystemState, { PermissionDeniedState } from './components/SystemState';
import { sanitizeFieldValue, isSanitizableTextField, stripEmoji } from './utils/emojiSanitizer';
import { getDefaultOwnerRoute } from './utils/defaultRoute';

const getStoredUser = () => {
  const raw = localStorage.getItem('user') || sessionStorage.getItem('user');
  if (!raw || raw === 'undefined') return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
};


const PermissionRoute = ({ children, permissionKey }) => {
  const navigate = useNavigate();
  const user = getStoredUser();
  if (!user) return <Navigate to="/login" replace />;

  const normalizedRole = String(user.role || '').toLowerCase();
  const isAdminUser = normalizedRole === 'admin' || normalizedRole === 'owner';
  if (isAdminUser) return children;

  if (!permissionKey) return children;
  if (user?.permissions?.[permissionKey]) return children;

  return (
    <main className="system-state-page">
      <PermissionDeniedState
        onHome={() => navigate(getDefaultOwnerRoute(user), { replace: true })}
        onBack={() => navigate(-1)}
      />
    </main>
  );
};

// Sends an old /owner/... address to the same page without the prefix, keeping its query and hash.
const LegacyOwnerRedirect = () => {
  const { pathname, search, hash } = useLocation();
  const target = pathname.replace(/^\/owner(?=\/|$)/, '') || '/dashboard';
  return <Navigate to={`${target}${search}${hash}`} replace />;
};

const ScrollToTop = () => {
  const { pathname } = useLocation();

  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
  }, [pathname]);

  return null;
};

const RouteFallback = () => {
  const navigate = useNavigate();
  const user = getStoredUser();
  const destination = user ? getDefaultOwnerRoute(user) : '/';

  return (
    <main className="system-state-page">
      <SystemState
        state="empty"
        title="Page not found"
        message="This address does not match an available FinStock screen. Return to a working page to continue."
        actionLabel={user ? 'Go to dashboard' : 'Go to home'}
        onAction={() => navigate(destination, { replace: true })}
        secondaryActionLabel="Go back"
        onSecondaryAction={() => navigate(-1)}
      />
    </main>
  );
};

function App() {
  useEffect(() => {
    const handleInputCapture = (event) => {
      sanitizeFieldValue(event.target);
    };

    const handlePasteCapture = (event) => {
      const target = event.target;
      if (!isSanitizableTextField(target)) {
        return;
      }

      const pastedText = event.clipboardData?.getData('text');
      if (typeof pastedText !== 'string') {
        return;
      }

      const sanitizedText = stripEmoji(pastedText);
      if (sanitizedText === pastedText) {
        return;
      }

      event.preventDefault();
      const start = target.selectionStart ?? target.value.length;
      const end = target.selectionEnd ?? target.value.length;
      target.setRangeText(sanitizedText, start, end, 'end');
      target.dispatchEvent(new Event('input', { bubbles: true }));
    };

    document.addEventListener('input', handleInputCapture, true);
    document.addEventListener('paste', handlePasteCapture, true);

    return () => {
      document.removeEventListener('input', handleInputCapture, true);
      document.removeEventListener('paste', handlePasteCapture, true);
    };
  }, []);

  return (
    <BrowserRouter>
      <GlobalStatus />
      <IdleSessionGuard />
      <OfflinePosSync />
      <ScrollToTop />
      <Routes>
        {/* Landing pages */}
        <Route path="/" element={<LandingPage />} />
        <Route path="/features" element={<FeaturesPage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/forgot-password" element={<ForgotPassword />} />
        <Route path="/DoctorX" element={<RegisterInvite />} />
        <Route path="/get-started" element={<RegisterInvite />} />

        {/* System pages, for the owner and staff alike; permissions decide what each person can open. */}
        <Route
          path="/dashboard"
          element={<PermissionRoute permissionKey="dashboard"><OwnerDashboard /></PermissionRoute>}
        />
        <Route
          path="/inventory/*"
          element={<PermissionRoute><OwnerInventory /></PermissionRoute>}
        />
        <Route
          path="/sales/*"
          element={<PermissionRoute><OwnerSales /></PermissionRoute>}
        />
        <Route
          path="/user-management/*"
          element={<PermissionRoute permissionKey="userManagement"><OwnerUserManagement /></PermissionRoute>}
        />
        <Route
          path="/settings/*"
          element={<PermissionRoute><OwnerSettings /></PermissionRoute>}
        />
        <Route path="/notifications" element={<PermissionRoute><Notifications /></PermissionRoute>} />
      
        {/* Addresses used to start with /owner. Old bookmarks and saved notification links still work. */}
        <Route path="/owner/*" element={<LegacyOwnerRedirect />} />
        <Route path="*" element={<RouteFallback />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
