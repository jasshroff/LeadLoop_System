import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import { DeleteAccount } from '../components/DeleteAccount.jsx';
import { EnquiryFormPanel } from '../components/EnquiryFormPanel.jsx';
import { Field } from '../components/Field.jsx';
import { PageHeader } from '../components/Layout.jsx';
import { ErrorState, FormError, Loading } from '../components/States.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { api } from '../services/api.js';
import { CURRENCIES } from '../utils/constants.js';
import { formatDateTime } from '../utils/format.js';
import { timeZoneOptions } from '../utils/timeZones.js';
import { useForm, validateNewPassword } from '../utils/useForm.js';
import { useLoad } from '../utils/useLoad.js';
import { useSubmit } from '../utils/useSubmit.js';

export function SettingsPage() {
  const { user } = useAuth();
  const { data: account, error, reload, setData } = useLoad(api.account);
  return (
    <>
      <PageHeader title="Settings" />
      <div className="detail detail-even">
        <div className="stack">
          {user.isOwner ? <BusinessForm /> : <NameForm />}
          {/* Asks for the password unless we know there is none. */}
          {user.isOwner && <Team needsPassword={account?.hasPassword !== false} />}
        </div>
        <div className="stack">
          {user.isOwner && <EnquiryFormPanel />}
          {error && <ErrorState error={error} onRetry={reload} />}
          {!account && !error && <Loading />}
          {account && <PasswordForm key={account.hasPassword} hasPassword={account.hasPassword} onChanged={setData} />}
          {user.isOwner && (
            <section className="panel" aria-labelledby="connections-title">
              <h2 id="connections-title">Google connections</h2>
              <p>
                <Link to="/emails">Gmail, thank-you emails and reminders</Link>
              </p>
              <p>
                <Link to="/google">Google Maps reviews</Link>
              </p>
            </section>
          )}
          {account && <DeleteAccount hasPassword={account.hasPassword} />}
        </div>
      </div>
    </>
  );
}

const SaveRow = ({ pending, saved, children }) => (
  <div className="actions">
    <button className="button primary" disabled={pending}>
      {pending ? 'Saving…' : children}
    </button>
    <span role="status" className="saved">
      {saved}
    </span>
  </div>
);

const ReadOnlyEmail = ({ email }) => (
  <Field label="Email" type="email" value={email} readOnly hint="Your email identifies your account and can’t be changed." />
);

/** Team members can change only their own name. */
function NameForm() {
  const { user, updateUser } = useAuth();
  const { field, onSubmit, pending, error, saved } = useForm({ name: user.name }, async (values) => {
    updateUser(await api.updateProfile(values));
    return 'Saved';
  });
  return (
    <form className="panel form" noValidate onSubmit={onSubmit} aria-labelledby="profile-title">
      <h2 id="profile-title">Your details</h2>
      <p>You’re on the {user.businessName} team. The owner manages the business settings.</p>
      <FormError error={error} />
      <Field label="Your name" autoComplete="name" maxLength={80} {...field('name')} />
      <ReadOnlyEmail email={user.email} />
      <SaveRow pending={pending} saved={saved}>
        Save details
      </SaveRow>
    </form>
  );
}

function BusinessForm() {
  const { user, updateUser } = useAuth();
  const { values, setValues, field, onSubmit, pending, error, saved } = useForm(
    {
      name: user.name,
      businessName: user.businessName,
      currencyCode: user.currencyCode,
      timeZone: user.timeZone,
      exchangeRate: '',
    },
    async ({ exchangeRate, ...profile }) => {
      const converting = profile.currencyCode !== user.currencyCode && exchangeRate.trim();
      updateUser(await api.updateProfile({ ...profile, ...(converting && { exchangeRate: Number(exchangeRate) }) }));
      setValues({ ...profile, exchangeRate: '' });
      return 'Saved';
    },
    ({ currencyCode, exchangeRate }) =>
      currencyCode !== user.currencyCode && exchangeRate.trim() && !/^\d*\.?\d+$/.test(exchangeRate.trim())
        ? { exchangeRate: 'Enter a number, such as 83.5.' }
        : {},
  );
  const zones = useMemo(() => timeZoneOptions(user.timeZone), [user.timeZone]);

  return (
    <form className="panel form" noValidate onSubmit={onSubmit} aria-labelledby="profile-title">
      <h2 id="profile-title">Your details</h2>
      <FormError error={error} />
      <Field label="Your name" autoComplete="name" maxLength={80} {...field('name')} />
      <Field
        label="Business name"
        autoComplete="organization"
        maxLength={100}
        hint="Customers see this in your emails."
        {...field('businessName')}
      />
      <ReadOnlyEmail email={user.email} />
      <Field label="Currency" options={CURRENCIES} {...field('currencyCode')} />
      {values.currencyCode !== user.currencyCode && (
        <Field
          label={`Exchange rate: 1 ${user.currencyCode} in ${values.currencyCode}`}
          optional
          inputMode="decimal"
          hint={`Converts every estimate at this rate. Leave it blank to keep the numbers, so 500 ${user.currencyCode} becomes 500 ${values.currencyCode}.`}
          {...field('exchangeRate')}
        />
      )}
      <Field label="Timezone" options={zones} hint="Decides when a follow-up is due today or overdue." {...field('timeZone')} />
      <SaveRow pending={pending} saved={saved}>
        Save details
      </SaveRow>
    </form>
  );
}

const blankPassword = { currentPassword: '', newPassword: '', repeatPassword: '' };

function PasswordForm({ hasPassword, onChanged }) {
  const { user } = useAuth();
  const { setValues, field, onSubmit, pending, error, saved } = useForm(
    blankPassword,
    async ({ currentPassword, newPassword }) => {
      const account = await api.changePassword(hasPassword ? { currentPassword, newPassword } : { newPassword });
      setValues(blankPassword);
      onChanged(account);
      return 'Password changed';
    },
    (values) => ({
      ...(hasPassword && !values.currentPassword && { currentPassword: 'Enter your current password.' }),
      ...validateNewPassword(values),
    }),
  );
  return (
    <form className="panel form" noValidate onSubmit={onSubmit} aria-labelledby="password-title">
      <h2 id="password-title">{hasPassword ? 'Change password' : 'Set a password'}</h2>
      {!hasPassword && <p>You sign in with Google. Add a password to sign in with your email address as well.</p>}
      <FormError error={error} />
      {/* Tells password managers which account this belongs to. */}
      <input type="text" name="username" autoComplete="username" value={user.email} readOnly hidden />
      {hasPassword && (
        <Field label="Current password" type="password" autoComplete="current-password" {...field('currentPassword')} />
      )}
      <Field label="New password" type="password" autoComplete="new-password" hint="At least 8 characters." {...field('newPassword')} />
      <Field label="Repeat new password" type="password" autoComplete="new-password" {...field('repeatPassword')} />
      <p className="hint">You’ll stay signed in here and be signed out on every other device.</p>
      <SaveRow pending={pending} saved={saved}>
        {hasPassword ? 'Change password' : 'Set password'}
      </SaveRow>
    </form>
  );
}

const blankInvite = { email: '', currentPassword: '' };

function Team({ needsPassword }) {
  const { user } = useAuth();
  const { data: team, error, reload, setData } = useLoad(api.team);
  const [invited, setInvited] = useState(null);
  const invite = useForm(
    blankInvite,
    async ({ email, currentPassword }) => {
      const { token, emailed, team: next } = await api.inviteMember({ email, ...(needsPassword && { currentPassword }) });
      setInvited({ email, emailed, link: `${window.location.origin}/join#${token}` });
      setData(next);
      invite.setValues(blankInvite);
    },
    ({ currentPassword }) =>
      needsPassword && !currentPassword ? { currentPassword: 'Enter your current password.' } : {},
  );
  const change = useSubmit(async (action) => {
    setData(await action());
    setInvited(null);
  });

  return (
    <section className="panel" aria-labelledby="team-title">
      <h2 id="team-title">Team</h2>
      <p>Invite people to work on your leads. They can’t change business settings, Gmail or Google reviews.</p>
      {error && <ErrorState error={error} onRetry={reload} />}
      {!team && !error && <Loading />}
      <FormError error={change.error} />
      {team?.members.some((member) => member.paused) && (
        <p className="notice">
          Your password was reset, so your team was signed out and paused. Allow access only for people you recognise, and
          remove anyone else.
        </p>
      )}
      {team && (
        <ul className="rows">
          {team.members.map((member) => (
            <li key={member.id} className="person">
              <span className="row-main">
                <strong>{member.name}</strong>
                <span>{member.email}</span>
                {member.paused && <span>Paused: can’t sign in</span>}
              </span>
              <span className="actions">
                {member.paused && (
                  <button
                    type="button"
                    className="button"
                    disabled={change.pending}
                    aria-label={`Allow access for ${member.name}`}
                    onClick={() => change.submit(() => api.restoreMember(member.id))}
                  >
                    Allow access
                  </button>
                )}
                <RemoveMember member={member} disabled={change.pending} onRemove={() => change.submit(() => api.removeMember(member.id))} />
              </span>
            </li>
          ))}
          {team.invites.map((item) => (
            <li key={item.id} className="person">
              <span className="row-main">
                <strong>{item.email}</strong>
                <span>Invited, until {formatDateTime(item.expiresAt, user.timeZone)}</span>
              </span>
              <button
                type="button"
                className="button"
                disabled={change.pending}
                aria-label={`Cancel the invitation for ${item.email}`}
                onClick={() => change.submit(() => api.cancelInvitation(item.id))}
              >
                Cancel
              </button>
            </li>
          ))}
        </ul>
      )}
      <form className="form" noValidate onSubmit={invite.onSubmit} aria-label="Invite someone">
        <FormError error={invite.error} />
        <Field label="Invite by email" type="email" autoComplete="off" {...invite.field('email')} />
        {needsPassword && (
          <Field
            label="Your current password"
            type="password"
            autoComplete="current-password"
            hint="Confirms it’s you, because they will see all your leads."
            {...invite.field('currentPassword')}
          />
        )}
        <div className="actions">
          <button className="button primary" disabled={invite.pending}>
            {invite.pending ? 'Inviting…' : 'Invite'}
          </button>
        </div>
      </form>
      <div role="status">
        {invited && (
          <div className="notice">
            <p>
              {invited.emailed
                ? `Invitation emailed to ${invited.email}. You can also share this link:`
                : `Send this link to ${invited.email} yourself. No email was sent.`}
            </p>
            <p className="link-text">{invited.link}</p>
            <p className="hint">It works once, for 7 days, and is shown only now.</p>
          </div>
        )}
      </div>
    </section>
  );
}

/** Asks once more in place, because removing someone deletes their sign-in. */
function RemoveMember({ member, disabled, onRemove }) {
  const [asking, setAsking] = useState(false);
  if (!asking) {
    return (
      <button type="button" className="button danger" aria-label={`Remove ${member.name}`} onClick={() => setAsking(true)}>
        Remove
      </button>
    );
  }
  return (
    <span className="actions">
      <button type="button" className="button danger" disabled={disabled} onClick={onRemove}>
        Remove {member.name}
      </button>
      <button type="button" className="button" onClick={() => setAsking(false)}>
        Keep
      </button>
    </span>
  );
}
