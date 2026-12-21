import { Link } from 'react-router';
import { useAuth } from '../context/AuthContext.jsx';

/** Lets the owner see, and skip, the thank-you that saving a lead would send. */
export function ThankYouChoice({ address, checked, onChange, when }) {
  const { user } = useAuth();
  return (
    <div>
      <label className="check">
        <input
          type="checkbox"
          disabled={!address}
          checked={Boolean(address) && checked}
          onChange={(event) => onChange(event.target.checked)}
        />
        <span>Send a thank-you email</span>
      </label>
      <p className="hint">
        {address ? `Sent to ${address} when you ${when}.` : 'Add an email address to send one.'}{' '}
        {user.isOwner && <Link to="/emails">Edit the message</Link>}
      </p>
    </div>
  );
}
