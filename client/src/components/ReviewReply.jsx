import { useState } from 'react';
import { api } from '../services/api.js';
import { useSubmit } from '../utils/useSubmit.js';
import { useForm } from '../utils/useForm.js';
import { Field } from './Field.jsx';
import { FormError } from './States.jsx';

export function ReviewReply({ review, name, onReplied }) {
  const [isOpen, setIsOpen] = useState(false);
  const auto = useSubmit(async () => onReplied(await api.autoReplyToReview(review.id)));
  if (!isOpen) {
    return (
      <>
        {review.autoReply && (
          <button
            type="button"
            className="button"
            disabled={auto.pending}
            aria-label={`Auto reply to ${name} on Google`}
            aria-describedby={`auto-reply-${review.id}`}
            onClick={() => auto.submit()}
          >
            {auto.pending ? 'Publishing…' : 'Auto reply'}
          </button>
        )}
        <button
          type="button"
          className="button"
          disabled={auto.pending}
          aria-label={`Reply to ${name} on Google`}
          onClick={() => setIsOpen(true)}
        >
          {review.hasReply ? 'Replace reply' : 'Reply on Google'}
        </button>
        {review.autoReply && (
          <p className="hint auto-reply" id={`auto-reply-${review.id}`}>
            Auto reply publishes this on Google Maps: “{review.autoReply}”
          </p>
        )}
        <FormError error={auto.error} />
      </>
    );
  }
  return (
    <ReplyForm
      review={review}
      name={name}
      onCancel={() => setIsOpen(false)}
      onReplied={async (feed) => {
        setIsOpen(false);
        await onReplied(feed);
      }}
    />
  );
}

function ReplyForm({ review, name, onReplied, onCancel }) {
  const { field, onSubmit, pending, error } = useForm(
    { comment: '' },
    async ({ comment }) => onReplied(await api.replyToReview(review.id, comment)),
    ({ comment }) => (comment.trim() ? {} : { comment: 'Write a reply.' }),
  );
  return (
    <form className="form row-form reply-form" noValidate onSubmit={onSubmit} aria-label={`Reply to ${name}`}>
      <FormError error={error} />
      <Field
        label="Public reply"
        as="textarea"
        rows={3}
        maxLength={4000}
        hint={`Everyone can read this on Google Maps, and Google tells the reviewer.${review.hasReply ? ' It replaces your earlier reply.' : ''}`}
        {...field('comment')}
      />
      <div className="actions">
        <button className="button primary" disabled={pending}>
          {pending ? 'Publishing…' : 'Publish reply'}
        </button>
        <button type="button" className="button" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  );
}
