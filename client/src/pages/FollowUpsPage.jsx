import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { ActivityForm } from '../components/ActivityForm.jsx';
import { FollowUp, StageBadge } from '../components/Badges.jsx';
import { PageHeader } from '../components/Layout.jsx';
import { Pager } from '../components/Pager.jsx';
import { EmptyState, ErrorState, Loading } from '../components/States.jsx';
import { api } from '../services/api.js';
import { useLoad } from '../utils/useLoad.js';

const GROUPS = [
  ['overdue', 'Overdue'],
  ['today', 'Due today'],
  ['upcoming', 'Upcoming'],
];

export function FollowUpsPage() {
  const [page, setPage] = useState(1);
  const { data: result, error, reload } = useLoad(
    (signal) => api.listLeads({ followUp: 'scheduled', sort: 'followUp', page }, signal),
    String(page),
  );
  const leads = result?.data;
  const lastPage = result?.meta.pages ?? 1;
  // Logging an interaction can empty the last page.
  useEffect(() => {
    if (page > lastPage) setPage(lastPage);
  }, [page, lastPage]);
  const [openId, setOpenId] = useState(null);
  const [savedName, setSavedName] = useState('');

  return (
    <>
      <PageHeader title="Follow-ups" />
      <p role="status" className="result-line">
        {savedName && `Interaction with ${savedName} logged.`}
      </p>
      {error && <ErrorState error={error} onRetry={reload} />}
      {!leads && !error && <Loading />}
      {result?.meta.count === 0 && (
        <div className="panel">
          <EmptyState title="No follow-ups scheduled">
            <p>Set a next follow-up date on an open lead and it will be listed here.</p>
            <Link className="button" to="/leads?followUp=none">
              See leads without a date
            </Link>
          </EmptyState>
        </div>
      )}
      {GROUPS.map(([status, title]) => {
        const group = leads?.filter((lead) => lead.followUpStatus === status) ?? [];
        if (!group.length) return null;
        return (
          <section key={status} className="panel" aria-labelledby={`group-${status}`}>
            <h2 id={`group-${status}`}>
              {title} {lastPage === 1 && <span className="count">{group.length}</span>}
            </h2>
            <ul className="rows">
              {group.map((lead) => {
                const isOpen = openId === lead.id;
                return (
                  <li key={lead.id}>
                    <div className="row">
                      <div className="row-main">
                        <Link to={`/leads/${lead.id}`}>{lead.contactName}</Link>
                        <span>{lead.serviceRequested}</span>
                      </div>
                      <StageBadge stage={lead.stage} />
                      <FollowUp lead={lead} />
                      <button
                        type="button"
                        className="button"
                        aria-expanded={isOpen}
                        aria-label={`Log interaction with ${lead.contactName}`}
                        onClick={() => setOpenId(isOpen ? null : lead.id)}
                      >
                        Log interaction
                      </button>
                    </div>
                    {isOpen && (
                      <div className="row-form">
                        <ActivityForm
                          lead={lead}
                          onCancel={() => setOpenId(null)}
                          onSaved={() => {
                            setOpenId(null);
                            setSavedName(lead.contactName);
                            reload();
                          }}
                        />
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
      {result && <Pager page={page} pages={lastPage} onChange={setPage} />}
    </>
  );
}
