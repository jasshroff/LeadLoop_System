/** The ready-made public reply to a review. A low rating gets an apology, never cheerful thanks. */
export function autoReplyText(review, businessName) {
  const thanks = review.reviewerName ? `Thank you, ${review.reviewerName},` : 'Thank you';
  if (review.starRating >= 4) {
    return `${thanks} for your ${review.starRating}-star review of ${businessName}. We appreciate your support and look forward to seeing you again.`;
  }
  if (review.starRating === 1 || review.starRating === 2) {
    return `${thanks} for your feedback. We are sorry that your experience with ${businessName} was not better. Please contact us so that we can try to put things right.`;
  }
  return `${thanks} for taking the time to review ${businessName}. We appreciate your feedback and will use it to improve.`;
}
