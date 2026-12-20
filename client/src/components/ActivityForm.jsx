import { useState } from 'react';
import { api } from '../services/api.js';
import { ACTIVITY_TYPES } from '../utils/constants.js';
import { useSubmit } from '../utils/useSubmit.js';
import { Field, focusFirstError } from './Field.jsx';
import { FormError } from './States.jsx';

/** Logs an interaction and, in the same request, sets the next follow-up date. */
export function ActivityForm({ lead, onSaved, onCancel }) {
  const [type, setType] = useState('call');
  const [summary, setSummary] = useState('');
  const [nextFollowUpOn, setNextFollowUpOn] = useState(lead.nextFollowUpOn ?? '');
  const [errors, setErrors] = useState({});
  const { submit, pending, error } = useSubmit(async (form) => {
    try {
      const updated = await api.addActivity(lead.id, {
        type,
        summary: summary.trim(),
        nextFollowUpOn: nextFollowUpOn || null,
      });
      setSummary('');
      setNextFollowUpOn(updated.nextFollowUpOn ?? '');
      onSaved(updated);
    } catch (err) {
      setErrors(err.fields ?? {});
      focusFirstError(form);
      throw err;
    }
  });

  function handleSubmit(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const found = {};
    if (!summary.trim()) found.summary = 'Describe what happened.';
    if (form.elements.nextFollowUpOn.validity.badInput) {
      found.nextFollowUpOn = 'Enter a complete, valid date.';
    }
    setErrors(found);
    if (Object.keys(found).length) focusFirstError(form);
    else submit(form);
  }

  return (
    <form className="form" onSubmit={handleSubmit} noValidate aria-label={`Log an interaction with ${lead.contactName}`}>
      <FormError error={error} />
      <div className="field-row">
        <Field label="Type" options={ACTIVITY_TYPES} value={type} error={errors.type} onChange={(e) => setType(e.target.value)} />
        <Field
          label="Next follow-up"
          optional
          type="date"
          max="9999-12-31"
          name="nextFollowUpOn"
          value={nextFollowUpOn}
          error={errors.nextFollowUpOn}
          onChange={(e) => setNextFollowUpOn(e.target.value)}
        />
      </div>
      <Field
        label="What happened?"
        as="textarea"
        rows={3}
        maxLength={500}
        value={summary}
        error={errors.summary}
        hint="This is a private record. Nothing is sent to the customer."
        onChange={(e) => setSummary(e.target.value)}
      />
      <div className="actions">
        <button className="button primary" disabled={pending}>
          {pending ? 'Saving…' : 'Log interaction'}
        </button>
        {onCancel && (
          <button type="button" className="button" onClick={onCancel}>
            Cancel
          </button>
        )}
      </div>
    </form>
  );
}
