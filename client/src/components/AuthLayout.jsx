import { Wordmark } from './Layout.jsx';

export const AuthLayout = ({ title, children }) => (
  <main className="auth">
    <title>{`${title} · LeadLoop`}</title>
    <Wordmark />
    <p className="pitch">Every inquiry, next follow-up and outcome in one simple pipeline.</p>
    <section className="panel">
      <h1>{title}</h1>
      {children}
    </section>
  </main>
);
