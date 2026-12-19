import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { expect, it, vi } from 'vitest';
import { LeadForm } from '../src/components/LeadForm.jsx';
import { ApiError } from '../src/services/api.js';

function setup(onSave = vi.fn().mockResolvedValue(), lead) {
  render(
    <MemoryRouter>
      <LeadForm lead={lead} currency="INR" submitLabel="Add lead" cancelTo="/leads" onSave={onSave} />
    </MemoryRouter>,
  );
  const user = userEvent.setup();
  return {
    onSave,
    type: (label, text) => user.type(screen.getByLabelText(label), text),
    chooseSource: () => user.selectOptions(screen.getByLabelText('Source'), 'referral'),
    submit: () => user.click(screen.getByRole('button', { name: 'Add lead' })),
  };
}

it('explains every missing field and focuses the first one', async () => {
  const form = setup();
  await form.submit();
  expect(screen.getByLabelText('Contact name')).toHaveAccessibleDescription('Enter a contact name.');
  expect(screen.getByLabelText('Phone')).toBeInvalid();
  expect(screen.getByLabelText('Email')).toBeInvalid();
  expect(screen.getByLabelText('Source')).toBeInvalid();
  await waitFor(() => expect(screen.getByLabelText('Contact name')).toHaveFocus());
  expect(form.onSave).not.toHaveBeenCalled();
});

it.each([
  ['Phone', '555-0142', { phone: '555-0142', email: '' }],
  ['Email', 'ana@example.com', { phone: '', email: 'ana@example.com' }],
])('accepts a lead with only: %s', async (label, value, contact) => {
  const form = setup();
  await form.type('Contact name', ' Ana ');
  await form.type(label, value);
  await form.type('Service needed', 'Tap repair');
  await form.chooseSource();
  await form.submit();
  expect(form.onSave).toHaveBeenCalledWith({
    contactName: 'Ana', serviceRequested: 'Tap repair', source: 'referral',
    estimatedValue: null, nextFollowUpOn: null, notes: '', ...contact,
  });
});

it.each([
  ['Phone', 'call me'],
  ['Email', 'ana@'],
  [/Estimated value/, '-5'],
  [/Estimated value/, '1,200'],
])('rejects a malformed %s: %s', async (label, value) => {
  const form = setup();
  await form.type(label, value);
  await form.submit();
  expect(screen.getByLabelText(label)).toBeInvalid();
  expect(form.onSave).not.toHaveBeenCalled();
});

it('keeps what was typed and shows the server’s field errors when saving fails', async () => {
  const onSave = vi.fn().mockRejectedValue(
    new ApiError({ status: 400, code: 'VALIDATION_ERROR', message: 'Please check the highlighted fields.', fields: { email: 'Server says no.' } }),
  );
  const form = setup(onSave, {
    contactName: 'Ana', email: 'ana@example.com', phone: '', serviceRequested: 'Tap', source: 'phone', estimatedValue: 12.5,
  });
  await form.submit();
  expect(await screen.findByRole('alert')).toHaveTextContent('Please check the highlighted fields.');
  expect(screen.getByLabelText('Email')).toHaveAccessibleDescription('Server says no.');
  expect(screen.getByLabelText('Contact name')).toHaveValue('Ana');
  expect(onSave.mock.calls[0][0].estimatedValue).toBe(12.5);
});
