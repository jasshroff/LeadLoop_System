import { useRef } from 'react';
import { useAuth } from '../context/AuthContext.jsx';
import { api } from '../services/api.js';
import { useForm } from '../utils/useForm.js';
import { Field } from './Field.jsx';
import { FormError } from './States.jsx';

const blank = { currentPassword: '', confirm: '' };

/** `hasPassword` false means a Google-only owner, who confirms by having signed in recently. */
export function DeleteAccount({ hasPassword }) {
  const { user, accountDeleted } = useAuth();
  const dialog = useRef(null);
  const { field, setValues, onSubmit, pending, error } = useForm(
    blank,
    async ({ currentPassword, confirm }) => {
      await api.deleteAccount({ confirm, ...(hasPassword && { currentPassword }) });
      accountDeleted();
    },
    ({ currentPassword, confirm }) => ({
      ...(hasPassword && !currentPassword && { currentPassword: 'Enter your current password.' }),
      ...(confirm.trim().toUpperCase() !== 'DELETE' && { confirm: 'Type DELETE to confirm.' }),
    }),
  );
  const close = () => {
    dialog.current.close();
    setValues(blank);
  };
  const what = user.isOwner
    ? `This permanently deletes ${user.businessName}: every lead and its history, your Google reviews, your enquiry form, and your team members’ sign-ins. LeadLoop’s access to your Google account is removed too.`
    : `This deletes your sign-in. The ${user.businessName} leads stay with the owner.`;

  return (
    <section className="panel" aria-labelledby="delete-account-title">
      <h2 id="delete-account-title">{user.isOwner ? 'Delete account' : 'Leave the team'}</h2>
      <p>{what}</p>
      <div className="actions">
        <button type="button" className="button danger" onClick={() => dialog.current.showModal()}>
          {user.isOwner ? 'Delete account' : 'Leave and delete my sign-in'}
        </button>
      </div>
      <dialog ref={dialog} aria-labelledby="delete-account-dialog" onClose={() => setValues(blank)}>
        <form className="form" noValidate onSubmit={onSubmit}>
          <h2 id="delete-account-dialog">{user.isOwner ? 'Delete your account?' : 'Leave the team?'}</h2>
          <p>{what}</p>
          <p>
            <strong>This can’t be undone.</strong>
          </p>
          <FormError error={error} />
          {/* Tells password managers which account this belongs to. */}
          <input type="text" name="username" autoComplete="username" value={user.email} readOnly hidden />
          {hasPassword && (
            <Field label="Current password" type="password" autoComplete="current-password" {...field('currentPassword')} />
          )}
          <Field label="Type DELETE to confirm" autoComplete="off" autoCapitalize="characters" {...field('confirm')} />
          <div className="actions">
            <button className="button danger" disabled={pending}>
              {pending ? 'Deleting…' : user.isOwner ? 'Delete everything' : 'Leave team'}
            </button>
            <button type="button" className="button" autoFocus onClick={close}>
              Cancel
            </button>
          </div>
        </form>
      </dialog>
    </section>
  );
}
