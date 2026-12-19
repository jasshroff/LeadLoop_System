import { Link } from 'react-router';
import { FollowUp, StageBadge } from '../components/Badges.jsx';
import { PageHeader } from '../components/Layout.jsx';
import { ReviewsPanel } from '../components/ReviewsPanel.jsx';
import { EmptyState, ErrorState, Loading } from '../components/States.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { api } from '../services/api.js';
import { formatMoney } from '../utils/format.js';
import { useLoad } from '../utils/useLoad.js';

const Card = ({ label, value, detail, to, tone }) => (
  <Link to={to} className={`card ${tone ?? ''}`}>
    <span className="card-label">{label}</span>
    <strong className="card-value">{value}</strong>
    <span className="card-detail">{detail}</span>
  </Link>
);

export function DashboardPage() {
  const { user } = useAuth();
  const { data, error, reload } = useLoad(api.dashboard);
  const money = (value) => formatMoney(value, user.currencyCode);
  const isEmpty = data && data.openCount + data.wonCount + data.lostCount === 0;

  return (
    <>
      <PageHeader title="Dashboard">
        <Link className="button primary" to="/leads/new">
          Add lead
        </Link>
      </PageHeader>
      {error && <ErrorState error={error} onRetry={reload} />}
      {!data && !error && <Loading />}
      {data && (
        <>
          <section className="cards" aria-label="Summary">
            <Card
              label="Follow-ups due"
              value={data.dueCount}
              detail={data.overdueCount ? `${data.overdueCount} overdue` : 'None overdue'}
              to="/follow-ups"
              tone={data.overdueCount ? 'card-alert' : ''}
            />
            <Card label="Open leads" value={data.openCount} detail="New, contacted or quoted" to="/leads?stage=open" />
            <Card label="Open value" value={money(data.openValue)} detail="Estimated, not invoiced" to="/leads?stage=open&sort=value" />
            <Card label="Won" value={data.wonCount} detail={`${money(data.wonValue)} estimated`} to="/leads?stage=won" />
          </section>
          <section className="panel">
            <div className="panel-header">
              <h2>Needs a follow-up</h2>
              <Link to="/follow-ups">All follow-ups</Link>
            </div>
            {isEmpty && (
              <EmptyState title="Add your first lead">
                <p>Record who got in touch and what they need. Set a date to follow up, and they’ll show up here.</p>
                <Link className="button" to="/leads/new">
                  Add lead
                </Link>
              </EmptyState>
            )}
            {!isEmpty && data.dueLeads.length === 0 && (
              <EmptyState title="Nothing is due today">
                <p>Leads appear here on the follow-up date you set.</p>
              </EmptyState>
            )}
            <ul className="rows">
              {data.dueLeads.map((lead) => (
                <li key={lead.id} className="row">
                  <div className="row-main">
                    <Link to={`/leads/${lead.id}`}>{lead.contactName}</Link>
                    <span>{lead.serviceRequested}</span>
                  </div>
                  <StageBadge stage={lead.stage} />
                  <FollowUp lead={lead} />
                </li>
              ))}
            </ul>
            {data.dueCount > data.dueLeads.length && (
              <p className="muted">
                Showing the {data.dueLeads.length} most pressing of {data.dueCount}.
              </p>
            )}
          </section>
        </>
      )}
      <ReviewsPanel />
    </>
  );
}
