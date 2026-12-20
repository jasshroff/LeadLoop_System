import { useState } from 'react';
import { useNavigate } from 'react-router';
import { GoogleButton, GoogleNotice } from '../components/GoogleAuth.jsx';
import { PageHeader } from '../components/Layout.jsx';
import { PROBLEMS } from '../components/ReviewsPanel.jsx';
import { EmptyState, ErrorState, FormError, Loading } from '../components/States.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useReviews } from '../context/ReviewsContext.jsx';
import { api } from '../services/api.js';
import { formatDateTime } from '../utils/format.js';
import { useLoad } from '../utils/useLoad.js';
import { useSubmit } from '../utils/useSubmit.js';

export function GooglePage() {
  const { feed, error, refresh } = useReviews();
  const [choosing, setChoosing] = useState(false);
  const connection = feed?.connection;
  return (
    <>
      <PageHeader title="Google reviews" />
      <GoogleNotice />
      {error && <ErrorState error={error} onRetry={refresh} />}
      {!feed && !error && <Loading />}
      {feed && !connection && <Connect />}
      {connection && (choosing || !connection.hasLocation) && connection.problem !== 'reconnect' && (
        <ChooseLocation onCancel={connection.hasLocation ? () => setChoosing(false) : undefined} />
      )}
      {connection && <Connected connection={connection} onChange={() => setChoosing(true)} />}
    </>
  );
}

const Connect = () => (
  <section className="panel">
    <h2>Connect your business on Google Maps</h2>
    <p>
      Sign in with the Google account that owns or manages your Business Profile. Google confirms which verified
      businesses are yours, and you choose one.
    </p>
    <p className="hint">LeadLoop reads your reviews and publishes only the replies you write. It never changes your profile.</p>
    <div className="actions">
      <GoogleButton mode="connect">Connect Google</GoogleButton>
    </div>
  </section>
);

function ChooseLocation({ onCancel }) {
  const { restoreUser } = useAuth();
  const { accept } = useReviews();
  const navigate = useNavigate();
  const { data: locations, error, reload } = useLoad(api.googleLocations);
  const [name, setName] = useState('');
  const { submit, pending, error: saveError } = useSubmit(async () => {
    accept(await api.chooseGoogleLocation(name));
    await restoreUser(); // the first location also names a new account's business
    navigate('/#reviews');
  });

  return (
    <section className="panel">
      <h2 id="choose-title">Choose your business</h2>
      {error && <ErrorState error={error} onRetry={reload} />}
      {!locations && !error && <Loading label="Asking Google for your businesses…" />}
      {locations?.length === 0 && (
        <EmptyState title="No businesses found">
          <p>This Google account doesn’t manage a Business Profile. Disconnect, then use the account that does.</p>
        </EmptyState>
      )}
      {locations?.length > 0 && (
        <form
          className="form"
          onSubmit={(event) => {
            event.preventDefault();
            submit();
          }}
        >
          <FormError error={saveError} />
          <div role="radiogroup" aria-labelledby="choose-title" className="choices">
            {locations.map((location) => (
              <label key={location.name} className="choice">
                <input
                  type="radio"
                  name="location"
                  value={location.name}
                  disabled={!location.verified}
                  checked={name === location.name}
                  onChange={() => setName(location.name)}
                />
                <span>
                  <strong>{location.title}</strong>
                  <span className="muted">{location.address || 'No street address'}</span>
                  {!location.verified && <span className="muted">Not verified by Google yet</span>}
                </span>
              </label>
            ))}
          </div>
          <div className="actions">
            <button className="button primary" disabled={!name || pending}>
              {pending ? 'Connecting…' : 'Use this business'}
            </button>
            {onCancel && (
              <button type="button" className="button" onClick={onCancel}>
                Cancel
              </button>
            )}
          </div>
        </form>
      )}
    </section>
  );
}

function Connected({ connection, onChange }) {
  const { user } = useAuth();
  const { accept, refresh } = useReviews();
  const check = useSubmit(async () => accept(await api.syncReviews()));
  const autoLead = useSubmit(async (value) => accept(await api.saveReviewSettings({ autoLead: value })));
  const disconnect = useSubmit(async () => {
    await api.disconnectGoogle();
    await refresh();
  });
  return (
    <section className="panel">
      <h2>{connection.locationTitle ?? 'Google account connected'}</h2>
      {connection.problem && <p className="form-error">{PROBLEMS[connection.problem]}</p>}
      <FormError error={check.error ?? disconnect.error} />
      <dl className="facts">
        <dt>Google account</dt>
        <dd>{connection.googleEmail}</dd>
        {connection.hasLocation && (
          <>
            <dt>Last checked</dt>
            <dd>{connection.lastSyncedAt ? formatDateTime(connection.lastSyncedAt, user.timeZone) : 'Not yet'}</dd>
          </>
        )}
        {connection.mapsUri && (
          <>
            <dt>Listing</dt>
            <dd>
              <a href={connection.mapsUri} target="_blank" rel="noreferrer">
                Open in Google Maps
              </a>
            </dd>
          </>
        )}
      </dl>
      <p className="hint">
        Reviews are checked every few minutes. Google allows them to be kept here for up to 30 days.
      </p>
      {connection.hasLocation && (
        <>
          <label className="check">
            <input
              type="checkbox"
              checked={connection.autoLead}
              disabled={autoLead.pending}
              onChange={(event) => autoLead.submit(event.target.checked)}
            />
            <span>Turn new reviews into leads</span>
          </label>
          <FormError error={autoLead.error} />
        </>
      )}
      <div className="actions">
        {connection.problem === 'reconnect' && <GoogleButton mode="connect">Connect Google again</GoogleButton>}
        {connection.hasLocation && connection.problem !== 'reconnect' && (
          <>
            <button type="button" className="button" disabled={check.pending} onClick={() => check.submit()}>
              {check.pending ? 'Checking…' : 'Check now'}
            </button>
            <button type="button" className="button" onClick={onChange}>
              Change business
            </button>
          </>
        )}
        <button type="button" className="button danger" disabled={disconnect.pending} onClick={() => disconnect.submit()}>
          {disconnect.pending ? 'Disconnecting…' : 'Disconnect'}
        </button>
      </div>
      <p className="hint">Disconnecting ends LeadLoop’s access and removes the reviews stored here. Your leads stay.</p>
    </section>
  );
}
