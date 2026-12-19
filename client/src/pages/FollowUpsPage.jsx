import { useState } from 'react';
import { Link } from 'react-router';
import { ActivityForm } from '../components/ActivityForm.jsx';
import { FollowUp, StageBadge } from '../components/Badges.jsx';
import { PageHeader } from '../components/Layout.jsx';
import { EmptyState, ErrorState, Loading } from '../components/States.jsx';
import { api } from '../services/api.js';
import { useLoad } from '../utils/useLoad.js';

const GROUPS = [
  ['overdue', 'Overdue'],
  ['today', 'Due today'],
  ['upcoming', 'Upcoming'],
];

export function FollowUpsPage() {
  const { data: leads, error, reload } = useLoad((signal) =>
    api.listLeads({ followUp: 'scheduled', sort: 'followUp' }, signal),
  );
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
      {leads?.length === 0 && (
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
              {title} <span className="count">{group.length}</span>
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
    </>
  );
}
