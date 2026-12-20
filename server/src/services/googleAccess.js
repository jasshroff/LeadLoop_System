import { open } from '../utils/secretBox.js';
import { GoogleError } from './googleApi.js';

/**
 * Runs an action with a fresh access token for a Gmail or Business Profile connection. Also
 * records why a Google call failed, so the interface can say what to do about it.
 */
export async function withAccessToken(connection, { google, secret }, action) {
  try {
    const refreshToken = open(connection.refreshToken, secret);
    if (!refreshToken) throw new GoogleError('reconnect', 'stored token cannot be read');
    return await action(await google.refresh(refreshToken));
  } catch (err) {
    if (err instanceof GoogleError) {
      console.error(err.message);
      await connection.updateOne({ $set: { problem: err.problem } });
    }
    throw err;
  }
}
