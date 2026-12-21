export const STAGES = ['new', 'contacted', 'quoted', 'won', 'lost'];
export const OPEN_STAGES = ['new', 'contacted', 'quoted'];
export const SOURCES = ['phone', 'walk-in', 'referral', 'social', 'website', 'google-review', 'enquiry-form', 'other'];
export const ACTIVITY_TYPES = ['call', 'message', 'meeting', 'note'];
export const CURRENCIES = ['INR', 'USD', 'EUR', 'GBP', 'CAD', 'AUD', 'NZD', 'SGD', 'AED', 'ZAR'];
export const FOLLOW_UP_FILTERS = ['overdue', 'today', 'due', 'upcoming', 'scheduled', 'none'];
export const LEAD_SORTS = ['updated', 'followUp', 'value', 'name'];
export const EMAIL_PLACEHOLDERS = ['leadName', 'businessName', 'service', 'reason'];
export const DEFAULT_THANK_YOU = {
  subject: 'Thank you for {reason} {businessName}',
  message: `Hi {leadName},

Thank you for {reason} {businessName}. We have received your request about "{service}" and will get back to you soon.

Kind regards,
{businessName}`,
};
// Used for Google reviewers while the owner still has the standard wording above, which
// answers a request rather than a review.
export const REVIEW_THANK_YOU = {
  subject: 'Thank you for your review of {businessName}',
  message: `Hi {leadName},

Thank you for taking the time to review {businessName} on Google. We appreciate your feedback.

Kind regards,
{businessName}`,
};
export const MAX_ESTIMATED_VALUE = 999_999_999.99;
