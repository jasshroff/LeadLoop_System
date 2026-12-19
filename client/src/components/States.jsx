export const Loading = ({ label = 'Loading…' }) => (
  <p className="state" role="status">
    {label}
  </p>
);

export const ErrorState = ({ error, onRetry }) => (
  <div className="state state-error" role="alert">
    <p>{error.message}</p>
    {onRetry && (
      <button type="button" className="button" onClick={onRetry}>
        Try again
      </button>
    )}
  </div>
);

export const EmptyState = ({ title, children }) => (
  <div className="state">
    <p className="state-title">{title}</p>
    {children}
  </div>
);

export const FormError = ({ error }) =>
  error ? (
    <p className="form-error" role="alert">
      {error.message}
    </p>
  ) : null;
