import { Navigate, Outlet, Route, Routes, useLocation } from 'react-router';
import { Layout } from './components/Layout.jsx';
import { ErrorState, Loading } from './components/States.jsx';
import { useAuth } from './context/AuthContext.jsx';
import { ReviewsProvider } from './context/ReviewsContext.jsx';
import { ForgotPasswordPage, JoinPage, ResetPasswordPage, VerifyEmailPage } from './pages/AccountLinkPages.jsx';
import { DashboardPage } from './pages/DashboardPage.jsx';
import { EditLeadPage } from './pages/EditLeadPage.jsx';
import { EmailSettingsPage } from './pages/EmailSettingsPage.jsx';
import { EnquiryPage } from './pages/EnquiryPage.jsx';
import { FollowUpsPage } from './pages/FollowUpsPage.jsx';
import { GooglePage } from './pages/GooglePage.jsx';
import { LeadDetailPage } from './pages/LeadDetailPage.jsx';
import { LeadsPage } from './pages/LeadsPage.jsx';
import { NewLeadPage } from './pages/NewLeadPage.jsx';
import { NotFoundPage } from './pages/NotFoundPage.jsx';
import { RegisterPage } from './pages/RegisterPage.jsx';
import { SettingsPage } from './pages/SettingsPage.jsx';
import { SignInPage } from './pages/SignInPage.jsx';

function SignedInOnly() {
  const { user, signedOut } = useAuth();
  const location = useLocation();
  if (!user) {
    // Return to this page after an expired session, but not after a deliberate sign-out:
    // the next person to sign in may have a different account.
    const state = signedOut ? null : { from: location.pathname + location.search };
    return <Navigate to="/sign-in" replace state={state} />;
  }
  return (
    <ReviewsProvider key={user.id}>
      <Layout />
    </ReviewsProvider>
  );
}

function OwnerOnly() {
  const { user } = useAuth();
  return user.isOwner ? <Outlet /> : <Navigate to="/" replace />;
}

function SignedOutOnly() {
  const { user } = useAuth();
  const location = useLocation();
  return user ? <Navigate to={location.state?.from ?? '/'} replace /> : <Outlet />;
}

export function App() {
  const { status, error, restore } = useAuth();
  if (status === 'loading') return <Loading label="Opening LeadLoop…" />;
  if (status === 'error') {
    return (
      <main className="page">
        <ErrorState error={error} onRetry={restore} />
      </main>
    );
  }
  return (
    <Routes>
      <Route element={<SignedOutOnly />}>
        <Route path="/sign-in" element={<SignInPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      </Route>
      {/* Emailed links, which must work whether or not someone is signed in. */}
      <Route path="/reset-password" element={<ResetPasswordPage />} />
      <Route path="/verify-email" element={<VerifyEmailPage />} />
      <Route path="/join" element={<JoinPage />} />
      {/* For customers, who have no account. */}
      <Route path="/enquire/:slug" element={<EnquiryPage />} />
      <Route element={<SignedInOnly />}>
        <Route index element={<DashboardPage />} />
        <Route path="/leads" element={<LeadsPage />} />
        <Route path="/leads/new" element={<NewLeadPage />} />
        <Route path="/leads/:id" element={<LeadDetailPage />} />
        <Route path="/leads/:id/edit" element={<EditLeadPage />} />
        <Route path="/follow-ups" element={<FollowUpsPage />} />
        <Route element={<OwnerOnly />}>
          <Route path="/emails" element={<EmailSettingsPage />} />
          <Route path="/google" element={<GooglePage />} />
        </Route>
        <Route path="/settings" element={<SettingsPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}
