import { useRef } from 'react';
import { api } from '../services/api.js';
import { useSubmit } from '../utils/useSubmit.js';
import { FormError } from './States.jsx';

export function DeleteLead({ lead, onDeleted }) {
  const dialog = useRef(null);
  const { submit, pending, error } = useSubmit(async () => {
    await api.deleteLead(lead.id);
    onDeleted();
  });
  return (
    <>
      <button type="button" className="button danger" onClick={() => dialog.current.showModal()}>
        Delete
      </button>
      <dialog ref={dialog} aria-labelledby="delete-title">
        <h2 id="delete-title">Delete {lead.contactName}?</h2>
        <p>This permanently removes the lead and its whole interaction history.</p>
        <FormError error={error} />
        <div className="actions">
          <button type="button" className="button danger" onClick={() => submit()} disabled={pending}>
            {pending ? 'Deleting…' : 'Delete lead'}
          </button>
          <button type="button" className="button" autoFocus onClick={() => dialog.current.close()}>
            Keep lead
          </button>
        </div>
      </dialog>
    </>
  );
}
