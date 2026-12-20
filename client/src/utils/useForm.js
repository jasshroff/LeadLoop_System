import { useState } from 'react';
import { focusFirstError } from '../components/Field.jsx';
import { useSubmit } from './useSubmit.js';

/**
 * Values, field errors and saving for a simple form. `save` may return a message to confirm
 * success. `validate` returns errors by field name.
 */
export function useForm(initial, save, validate) {
  const [values, setValues] = useState(initial);
  const [localErrors, setLocalErrors] = useState({});
  const [saved, setSaved] = useState('');
  const { submit, pending, error } = useSubmit(async (form) => {
    try {
      setSaved((await save(values)) ?? '');
    } catch (err) {
      focusFirstError(form);
      throw err;
    }
  });

  function onSubmit(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const found = validate?.(values) ?? {};
    setLocalErrors(found);
    setSaved('');
    if (Object.keys(found).length) focusFirstError(form);
    else submit(form);
  }

  const field = (name) => ({
    name,
    value: values[name],
    error: localErrors[name] ?? error?.fields[name],
    onChange: (event) => {
      setSaved('');
      setValues({ ...values, [name]: event.target.value });
    },
  });
  return { values, setValues, field, onSubmit, pending, error, saved };
}

export function validateNewPassword({ newPassword, repeatPassword }) {
  if (newPassword.length < 8) return { newPassword: 'Use at least 8 characters.' };
  if (newPassword !== repeatPassword) return { repeatPassword: 'The two passwords do not match.' };
  return {};
}
