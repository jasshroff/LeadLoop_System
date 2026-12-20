import { Link, NavLink, Outlet } from 'react-router';
import { useAuth } from '../context/AuthContext.jsx';
import { useSubmit } from '../utils/useSubmit.js';
import { ReviewPopup } from './ReviewPopup.jsx';
import { FormError } from './States.jsx';
import { VerifyBanner } from './VerifyBanner.jsx';

export const Wordmark = () => (
  <span className="wordmark">
    <img src="/favicon.svg" alt="" width="28" height="28" />
    LeadLoop
  </span>
);

export function Layout() {
  const { user, signOut } = useAuth();
  const { submit, pending, error } = useSubmit(signOut);
  return (
    <>
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <header className="topbar">
        <div className="topbar-inner">
          <Link to="/" aria-label="LeadLoop dashboard">
            <Wordmark />
          </Link>
          <nav aria-label="Main">
            <NavLink to="/" end>
              Dashboard
            </NavLink>
            <NavLink to="/leads">Leads</NavLink>
            <NavLink to="/follow-ups">Follow-ups</NavLink>
            {user.isOwner && <NavLink to="/emails">Emails</NavLink>}
          </nav>
          <div className="account">
            <span className="business">{user.businessName}</span>
            <NavLink to="/settings" className="account-link">
              Settings
            </NavLink>
            <button type="button" className="link-button" onClick={() => submit()} disabled={pending}>
              Sign out
            </button>
          </div>
        </div>
      </header>
      <main className="page" id="main" tabIndex={-1}>
        <FormError error={error} />
        <VerifyBanner />
        <Outlet />
      </main>
      <ReviewPopup />
      <footer className="footer">
        LeadLoop sends thank-you emails, emails you write, and review replies you publish. Interactions you log are private.
      </footer>
    </>
  );
}

export function PageHeader({ title, children }) {
  return (
    <div className="page-header">
      <title>{`${title} · LeadLoop`}</title>
      <h1>{title}</h1>
      {children && <div className="actions">{children}</div>}
    </div>
  );
}
