// The only module that talks to Google. Uses the stable v4.9 reviews API; its replacement
// (businessprofilereviews.googleapis.com) is still v1alpha.

import { ApiError } from '../utils/errors.js';

export const GOOGLE_ENDPOINTS = {
  authorize: 'https://accounts.google.com/o/oauth2/v2/auth',
  token: 'https://oauth2.googleapis.com/token',
  revoke: 'https://oauth2.googleapis.com/revoke',
  userInfo: 'https://openidconnect.googleapis.com/v1/userinfo',
  accounts: 'https://mybusinessaccountmanagement.googleapis.com/v1',
  information: 'https://mybusinessbusinessinformation.googleapis.com/v1',
  reviews: 'https://mybusiness.googleapis.com/v4',
  gmail: 'https://gmail.googleapis.com/gmail/v1',
};

export const BUSINESS_SCOPE = 'https://www.googleapis.com/auth/business.manage';
// Send only: LeadLoop can never read the owner's mailbox.
export const GMAIL_SCOPE = 'https://www.googleapis.com/auth/gmail.send';
const STARS = { ONE: 1, TWO: 2, THREE: 3, FOUR: 4, FIVE: 5 };
const TIMEOUT_MS = 10_000;

/** `problem` is what the owner can act on: reconnect, no-access, api-disabled or unavailable. */
export class GoogleError extends Error {
  constructor(problem, detail) {
    super(`Google request failed: ${detail}`);
    this.name = 'GoogleError';
    this.problem = problem;
  }
}

const PROBLEM_RESPONSES = {
  reconnect: [409, 'GOOGLE_RECONNECT', 'Google access has ended. Please connect Google again.'],
  'no-access': [
    502,
    'GOOGLE_NO_ACCESS',
    'Google refused access. LeadLoop’s Google project may still be waiting for Business Profile API approval.',
  ],
  'api-disabled': [
    502,
    'GOOGLE_API_DISABLED',
    'A Google API that LeadLoop needs is switched off in its Google Cloud project.',
  ],
  unavailable: [502, 'GOOGLE_UNAVAILABLE', 'Google did not respond. Please try again shortly.'],
};

export const googleProblem = (err) => new ApiError(...PROBLEM_RESPONSES[err.problem]);

async function call(url, options = {}) {
  let response;
  let body;
  try {
    response = await fetch(url, { ...options, signal: AbortSignal.timeout(TIMEOUT_MS) });
    body = await response.json().catch(() => null);
  } catch (err) {
    throw new GoogleError('unavailable', err.name);
  }
  if (response.ok) return body ?? {};

  const reason = typeof body?.error === 'string' ? body.error : body?.error?.status;
  const detail = `${response.status} ${reason ?? ''}`.trim();
  if (response.status === 401 || reason === 'invalid_grant') throw new GoogleError('reconnect', detail);
  // Approval does not switch the APIs on: each one must also be enabled in Google Cloud.
  const details = Array.isArray(body?.error?.details) ? body.error.details : [];
  if (details.some((item) => item?.reason === 'SERVICE_DISABLED')) {
    throw new GoogleError('api-disabled', `${detail} SERVICE_DISABLED (${new URL(url).hostname})`);
  }
  // Projects awaiting Google's approval have a quota of 0, which is reported as 429.
  if (response.status === 403 || response.status === 429) throw new GoogleError('no-access', detail);
  throw new GoogleError('unavailable', detail);
}

const get = (base, path, params, accessToken) =>
  call(`${base}${path}?${new URLSearchParams(params)}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

async function getAllPages(base, path, params, key, accessToken) {
  const items = [];
  let pageToken;
  do {
    const page = await get(base, path, { ...params, ...(pageToken && { pageToken }) }, accessToken);
    items.push(...(page[key] ?? []));
    pageToken = page.nextPageToken;
  } while (pageToken);
  return items;
}

export function googleApi({ clientId, clientSecret, redirectUri, endpoints }) {
  const requestToken = (params) =>
    call(endpoints.token, {
      method: 'POST',
      body: new URLSearchParams({ client_id: clientId, client_secret: clientSecret, ...params }),
    });

  return {
    /** `access` is the one extra permission to ask for, if any. */
    authorizeUrl({ state, challenge, access, loginHint }) {
      const url = new URL(endpoints.authorize);
      url.search = new URLSearchParams({
        client_id: clientId,
        redirect_uri: redirectUri,
        response_type: 'code',
        scope: ['openid email profile', access].filter(Boolean).join(' '),
        state,
        code_challenge: challenge,
        code_challenge_method: 'S256',
        // Offline access plus fresh consent is what makes Google return a refresh token.
        ...(loginHint && { login_hint: loginHint }),
        ...(access
          ? { access_type: 'offline', prompt: 'consent select_account' }
          : { prompt: 'select_account' }),
      });
      return url.toString();
    },

    async exchangeCode(code, verifier) {
      const tokens = await requestToken({
        grant_type: 'authorization_code',
        code,
        code_verifier: verifier,
        redirect_uri: redirectUri,
      });
      return {
        accessToken: tokens.access_token,
        refreshToken: tokens.refresh_token,
        // Owners can untick individual permissions on Google's consent screen.
        scopes: (tokens.scope ?? '').split(' '),
      };
    },

    async refresh(refreshToken) {
      const tokens = await requestToken({ grant_type: 'refresh_token', refresh_token: refreshToken });
      return tokens.access_token;
    },

    profile: (accessToken) =>
      call(endpoints.userInfo, { headers: { Authorization: `Bearer ${accessToken}` } }),

    async revoke(token) {
      await fetch(endpoints.revoke, {
        method: 'POST',
        body: new URLSearchParams({ token }),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    },

    async locations(accessToken) {
      const accounts = await getAllPages(endpoints.accounts, '/accounts', { pageSize: 20 }, 'accounts', accessToken);
      const byName = new Map();
      for (const account of accounts) {
        const locations = await getAllPages(
          endpoints.information,
          `/${account.name}/locations`,
          { pageSize: 100, readMask: 'name,title,storefrontAddress,metadata' },
          'locations',
          accessToken,
        );
        for (const { name, title, storefrontAddress: address, metadata } of locations) {
          // The same location can be listed under more than one account.
          if (byName.has(name)) continue;
          byName.set(name, {
            name: `${account.name}/${name}`,
            title: title ?? '',
            address: [...(address?.addressLines ?? []), address?.locality, address?.postalCode]
              .filter(Boolean)
              .join(', '),
            mapsUri: metadata?.mapsUri ?? null,
            verified: metadata?.hasVoiceOfMerchant === true,
          });
        }
      }
      return [...byName.values()];
    },

    sendEmail: (rawEmail, accessToken) =>
      call(`${endpoints.gmail}/users/me/messages/send`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ raw: rawEmail.toString('base64url') }),
      }),

    /** Publishes a public reply, replacing any earlier one. Google notifies the reviewer. */
    replyToReview: (locationName, reviewId, comment, accessToken) =>
      call(`${endpoints.reviews}/${locationName}/reviews/${encodeURIComponent(reviewId)}/reply`, {
        method: 'PUT',
        headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ comment }),
      }),

    /** One page of 50, most recently updated first. Only the first page is ever stored. */
    async recentReviews(locationName, accessToken, pageToken) {
      const page = await get(
        endpoints.reviews,
        `/${locationName}/reviews`,
        { pageSize: 50, orderBy: 'updateTime desc', ...(pageToken && { pageToken }) },
        accessToken,
      );
      return {
        averageRating: page.averageRating ?? null,
        totalReviews: page.totalReviewCount ?? 0,
        nextPageToken: page.nextPageToken ?? null,
        reviews: (page.reviews ?? []).map((review) => ({
          googleReviewId: review.reviewId,
          reviewerName: review.reviewer?.isAnonymous ? '' : (review.reviewer?.displayName ?? ''),
          starRating: STARS[review.starRating] ?? null,
          comment: review.comment ?? '',
          hasReply: Boolean(review.reviewReply),
          reviewedAt: new Date(review.createTime),
          googleUpdatedAt: new Date(review.updateTime ?? review.createTime),
        })),
      };
    },
  };
}
