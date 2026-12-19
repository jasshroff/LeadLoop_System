import { Link, NavLink, Outlet } from 'react-router';
import { useAuth } from '../context/AuthContext.jsx';
import { useSubmit } from '../utils/useSubmit.js';
import { ReviewPopup } from './ReviewPopup.jsx';
import { FormError } from './States.jsx';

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
          </nav>
          <div className="account">
            <span className="business">{user.businessName}</span>
            <button type="button" className="link-button" onClick={() => submit()} disabled={pending}>
              Sign out
            </button>
          </div>
        </div>
      </header>
      <main className="page" id="main" tabIndex={-1}>
        <FormError error={error} />
        <Outlet />
      </main>
      <ReviewPopup />
      <footer className="footer">
        LeadLoop keeps a record of your conversations. It doesn’t send calls, messages or emails.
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
