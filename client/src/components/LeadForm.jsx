import { useState } from 'react';
import { Link } from 'react-router';
import { SOURCES } from '../utils/constants.js';
import { emptyLead, toFormValues, toPayload, validateLead } from '../utils/leadForm.js';
import { useSubmit } from '../utils/useSubmit.js';
import { Field, focusFirstError } from './Field.jsx';
import { FormError } from './States.jsx';

export function LeadForm({ lead, currency, submitLabel, cancelTo, onSave, children }) {
  const [values, setValues] = useState(lead ? toFormValues(lead) : emptyLead);
  const [errors, setErrors] = useState({});
  const { submit, pending, error } = useSubmit(async (form) => {
    try {
      await onSave(toPayload(values));
    } catch (err) {
      setErrors(err.fields ?? {});
      focusFirstError(form);
      throw err;
    }
  });

  function handleSubmit(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const found = validateLead(values, { contactOptional: lead?.fromGoogleReview });
    // A half-typed date reads as '' and would otherwise be saved silently as "no date".
    if (form.elements.nextFollowUpOn.validity.badInput) {
      found.nextFollowUpOn = 'Enter a complete, valid date.';
    }
    setErrors(found);
    if (Object.keys(found).length) focusFirstError(form);
    else submit(form);
  }

  const field = (name) => ({
    name,
    value: values[name],
    error: errors[name],
    onChange: (event) => setValues({ ...values, [name]: event.target.value }),
  });

  return (
    <form className="panel form" onSubmit={handleSubmit} noValidate>
      <FormError error={error} />
      <fieldset>
        <legend>Contact</legend>
        <Field label="Contact name" maxLength={100} autoComplete="off" {...field('contactName')} />
        <p className="hint">{lead?.fromGoogleReview
            ? 'Google doesn’t share reviewers’ contact details. Add any you have.'
            : 'Add a phone number, an email address, or both.'}</p>
        <div className="field-row">
          <Field label="Phone" type="tel" maxLength={30} autoComplete="off" {...field('phone')} />
          <Field label="Email" type="email" maxLength={254} autoComplete="off" {...field('email')} />
        </div>
      </fieldset>
      <fieldset>
        <legend>Opportunity</legend>
        <Field label="Service needed" maxLength={160} {...field('serviceRequested')} />
        <div className="field-row">
          <Field label="Source" options={[['', 'Choose a source'], ...SOURCES]} {...field('source')} />
          <Field label={`Estimated value (${currency})`} optional inputMode="decimal" {...field('estimatedValue')} />
          <Field label="Next follow-up" optional type="date" max="9999-12-31" {...field('nextFollowUpOn')} />
        </div>
        <Field label="Notes" optional as="textarea" rows={4} maxLength={2000} {...field('notes')} />
      </fieldset>
      {children?.(values)}
      <div className="actions">
        <button className="button primary" disabled={pending}>
          {pending ? 'Saving…' : submitLabel}
        </button>
        <Link className="button" to={cancelTo}>
          Cancel
        </Link>
      </div>
    </form>
  );
}
