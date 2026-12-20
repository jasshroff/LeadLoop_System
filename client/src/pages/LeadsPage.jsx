import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { FollowUp, StageBadge } from '../components/Badges.jsx';
import { Field } from '../components/Field.jsx';
import { PageHeader } from '../components/Layout.jsx';
import { Pager } from '../components/Pager.jsx';
import { EmptyState, ErrorState, Loading } from '../components/States.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { api } from '../services/api.js';
import { SOURCES, STAGES, labelFor } from '../utils/constants.js';
import { formatMoney, plural } from '../utils/format.js';
import { useLoad } from '../utils/useLoad.js';

const FILTERS = ['search', 'stage', 'source', 'followUp', 'sort', 'page'];
const STAGE_OPTIONS = [['', 'All stages'], ['open', 'All open'], ['closed', 'All closed'], ...STAGES];
const SOURCE_OPTIONS = [['', 'All sources'], ...SOURCES];
const FOLLOW_UP_OPTIONS = [
  ['', 'Any follow-up'],
  ['overdue', 'Overdue'],
  ['today', 'Due today'],
  ['upcoming', 'Upcoming'],
  ['none', 'No date set'],
];
const SORT_OPTIONS = [
  ['', 'Recently updated'],
  ['followUp', 'Next follow-up'],
  ['value', 'Highest value'],
  ['name', 'Contact name'],
];

export function LeadsPage() {
  const { user } = useAuth();
  // Filters live in the URL, so Back, refresh and bookmarks all keep them.
  const [params, setParams] = useSearchParams();
  const filters = Object.fromEntries(FILTERS.map((name) => [name, params.get(name) ?? '']));
  const { data: result, error, loading, reload } = useLoad(
    (signal) => api.listLeads(filters, signal),
    JSON.stringify(filters),
  );

  const leads = result?.data;

  const setFilter = (name, value) =>
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        if (value) next.set(name, value);
        else next.delete(name);
        if (name !== 'page') next.delete('page'); // a new filter starts from the first page
        return next;
      },
      { replace: true },
    );

  const isFiltered = FILTERS.some((name) => !['sort', 'page'].includes(name) && filters[name]);
  const select = (name) => ({
    value: filters[name],
    onChange: (event) => setFilter(name, event.target.value),
  });

  return (
    <>
      <PageHeader title="Leads">
        <Link className="button primary" to="/leads/new">
          Add lead
        </Link>
      </PageHeader>
      <search className="filters">
        <SearchField value={filters.search} onChange={(value) => setFilter('search', value)} />
        <Field label="Stage" options={STAGE_OPTIONS} {...select('stage')} />
        <Field label="Source" options={SOURCE_OPTIONS} {...select('source')} />
        <Field label="Follow-up" options={FOLLOW_UP_OPTIONS} {...select('followUp')} />
        <Field label="Sort by" options={SORT_OPTIONS} {...select('sort')} />
      </search>
      <div className="result-line">
        <span role="status">{!error && leads && (loading ? 'Updating…' : plural(result.meta.count, 'lead'))}</span>
        {isFiltered && (
          <button type="button" className="link-button" onClick={() => setParams({}, { replace: true })}>
            Clear filters
          </button>
        )}
      </div>
      {error && <ErrorState error={error} onRetry={reload} />}
      {!leads && loading && <Loading />}
      {!error && result?.meta.count === 0 && !loading && (
        <div className="panel">
          {isFiltered ? (
            <EmptyState title="No leads match these filters" />
          ) : (
            <EmptyState title="No leads yet">
              <p>Add an inquiry as soon as it comes in, even if all you have is a name and a number.</p>
            </EmptyState>
          )}
        </div>
      )}
      {!error && leads?.length > 0 && <LeadTable leads={leads} currency={user.currencyCode} />}
      {!error && result && (
        <Pager
          page={Math.min(result.meta.page, result.meta.pages + 1)}
          pages={result.meta.pages}
          onChange={(page) => {
            setFilter('page', page > 1 ? String(page) : '');
            window.scrollTo(0, 0);
          }}
        />
      )}
    </>
  );
}

function SearchField({ value, onChange }) {
  const [text, setText] = useState(value);
  const sent = useRef(value);

  // Follow changes made elsewhere, such as Clear filters or the Back button.
  useEffect(() => {
    if (value !== sent.current) {
      sent.current = value;
      setText(value);
    }
  }, [value]);

  useEffect(() => {
    const trimmed = text.trim();
    if (trimmed === sent.current) return undefined;
    const timer = setTimeout(() => {
      sent.current = trimmed;
      onChange(trimmed);
    }, 250);
    return () => clearTimeout(timer);
    // Only typing should restart the timer; `onChange` is a new function every render.
  }, [text]);

  return (
    <Field
      label="Search"
      type="search"
      maxLength={100}
      placeholder="Name, contact, service or notes"
      value={text}
      onChange={(event) => setText(event.target.value)}
    />
  );
}

// Explicit roles keep table semantics when CSS turns rows into cards on narrow screens.
const Cell = ({ label, children }) => (
  <td role="cell" data-label={label}>
    {children}
  </td>
);

function LeadTable({ leads, currency }) {
  return (
    <div className="panel table-panel">
      <table role="table" aria-label="Leads">
        <thead role="rowgroup">
          <tr role="row">
            {['Contact', 'Stage', 'Source', 'Next follow-up', 'Value'].map((heading) => (
              <th key={heading} role="columnheader" scope="col">
                {heading}
              </th>
            ))}
          </tr>
        </thead>
        <tbody role="rowgroup">
          {leads.map((lead) => (
            <tr key={lead.id} role="row">
              <td role="cell" className="cell-main">
                <Link to={`/leads/${lead.id}`}>{lead.contactName}</Link>
                <span>{lead.serviceRequested}</span>
              </td>
              <Cell label="Stage">
                <StageBadge stage={lead.stage} />
              </Cell>
              <Cell label="Source">{labelFor(SOURCES, lead.source)}</Cell>
              <Cell label="Next follow-up">
                <FollowUp lead={lead} />
              </Cell>
              <Cell label="Value">
                <span className={lead.estimatedValue === null ? 'muted' : 'number'}>
                  {formatMoney(lead.estimatedValue, currency)}
                </span>
              </Cell>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
