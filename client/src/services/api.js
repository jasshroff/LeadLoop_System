// Empty when the API shares the client's origin (development proxy, or single-service deploy).
const BASE_URL = (import.meta.env.VITE_API_URL ?? '').replace(/\/$/, '');

export class ApiError extends Error {
  constructor({ status, code, message, fields }) {
    super(message);
    this.status = status;
    this.code = code;
    this.fields = fields ?? {};
  }
}

let onUnauthorized = () => {};
/** Lets the auth context react when any request finds that the session has ended. */
export const setUnauthorizedHandler = (handler) => {
  onUnauthorized = handler;
};

async function request(path, { method = 'GET', body, signal, withMeta = false } = {}) {
  let response;
  try {
    response = await fetch(`${BASE_URL}/api${path}`, {
      method,
      signal,
      credentials: 'include',
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body && JSON.stringify(body),
    });
  } catch (err) {
    if (err.name === 'AbortError') throw err;
    throw new ApiError({
      status: 0,
      code: 'NETWORK_ERROR',
      message: 'Could not reach LeadLoop. Check your connection and try again.',
    });
  }

  if (response.status === 204) return null;
  const payload = await response.json().catch(() => null);
  if (response.ok && payload) return withMeta ? payload : payload.data;

  if (response.status === 401) onUnauthorized();
  throw new ApiError({
    status: response.status,
    code: payload?.error?.code ?? 'UNEXPECTED_RESPONSE',
    message: payload?.error?.message ?? 'LeadLoop did not respond as expected. Please try again.',
    fields: payload?.error?.fields,
  });
}

/** A page address rather than a request: the browser itself goes to Google and back. */
export const googleStartUrl = (mode) =>
  `${BASE_URL}/api/google/start?${new URLSearchParams({
    mode,
    timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone ?? '',
  })}`;

const leadPath = (id) => `/leads/${encodeURIComponent(id)}`;

export const api = {
  me: () => request('/auth/me'),
  register: (body) => request('/auth/register', { method: 'POST', body }),
  login: (body) => request('/auth/login', { method: 'POST', body }),
  authOptions: (signal) => request('/auth/options', { signal }),
  forgotPassword: (email) => request('/auth/forgot', { method: 'POST', body: { email } }),
  resetPassword: (token, password) => request('/auth/reset', { method: 'POST', body: { token, password } }),
  verifyEmail: (token) => request('/auth/verify', { method: 'POST', body: { token } }),
  resendVerification: () => request('/auth/verify/resend', { method: 'POST' }),
  invitation: (token) => request('/auth/invitation', { method: 'POST', body: { token } }),
  join: (body) => request('/auth/join', { method: 'POST', body }),
  logout: () => request('/auth/logout', { method: 'POST' }),

  dashboard: (signal) => request('/dashboard/summary', { signal }),

  listLeads: (filters, signal) => {
    const query = new URLSearchParams(Object.entries(filters).filter(([, value]) => value));
    return request(`/leads?${query}`, { signal, withMeta: true }); // { data, meta }
  },
  getLead: (id, signal) => request(leadPath(id), { signal }),
  createLead: (body) => request('/leads', { method: 'POST', body }),
  updateLead: (id, body) => request(leadPath(id), { method: 'PATCH', body }),
  changeStage: (id, stage) => request(`${leadPath(id)}/stage`, { method: 'PATCH', body: { stage } }),
  addActivity: (id, body) => request(`${leadPath(id)}/activities`, { method: 'POST', body }),
  deleteLead: (id) => request(leadPath(id), { method: 'DELETE' }),
  sendThankYou: (id) => request(`${leadPath(id)}/thank-you`, { method: 'POST' }),

  emailLead: (id, body) => request(`${leadPath(id)}/emails`, { method: 'POST', body }),

  enquiryForm: (slug, signal) => request(`/enquiries/${encodeURIComponent(slug)}`, { signal }),
  sendEnquiry: (slug, body) => request(`/enquiries/${encodeURIComponent(slug)}`, { method: 'POST', body }),
  enquirySettings: (signal) => request('/settings/enquiry', { signal }),
  saveEnquirySettings: (body) => request('/settings/enquiry', { method: 'PUT', body }),
  replaceEnquiryLink: () => request('/settings/enquiry/link', { method: 'POST' }),

  team: (signal) => request('/settings/team', { signal }),
  inviteMember: (body) => request('/settings/team/invitations', { method: 'POST', body }),
  restoreMember: (id) => request(`/settings/team/members/${id}/restore`, { method: 'POST' }),
  cancelInvitation: (id) => request(`/settings/team/invitations/${id}`, { method: 'DELETE' }),
  removeMember: (id) => request(`/settings/team/members/${id}`, { method: 'DELETE' }),

  account: (signal) => request('/settings/account', { signal }),
  deleteAccount: (body) => request('/settings/account', { method: 'DELETE', body }),
  updateProfile: (body) => request('/settings/profile', { method: 'PUT', body }),
  changePassword: (body) => request('/settings/password', { method: 'PUT', body }),

  emailSettings: (signal) => request('/settings/email', { signal }),
  saveEmailSettings: (body) => request('/settings/email', { method: 'PUT', body }),

  disconnectGmail: () => request('/settings/email/connection', { method: 'DELETE' }),

  googleStatus: (signal) => request('/google/status', { signal }),
  connectGoogle: (body) => request('/google/connect', { method: 'POST', body }), // { url } to open
  googleLocations: (signal) => request('/google/locations', { signal }),
  chooseGoogleLocation: (name) => request('/google/location', { method: 'PUT', body: { name } }),
  disconnectGoogle: () => request('/google/connection', { method: 'DELETE' }),

  reviews: () => request('/reviews'),
  olderReviews: (pageToken) => request(`/reviews/older?${new URLSearchParams(pageToken ? { pageToken } : {})}`),
  replyToReview: (id, comment) => request(`/reviews/${id}/reply`, { method: 'POST', body: { comment } }),
  autoReplyToReview: (id) => request(`/reviews/${id}/auto-reply`, { method: 'POST' }),
  addReviewAsLead: (id) => request(`/reviews/${id}/lead`, { method: 'POST' }),
  saveReviewSettings: (body) => request('/reviews/settings', { method: 'PUT', body }),
  syncReviews: () => request('/reviews/sync', { method: 'POST' }),
  markReviewsSeen: (ids) => request('/reviews/seen', { method: 'POST', body: { ids } }),
};
