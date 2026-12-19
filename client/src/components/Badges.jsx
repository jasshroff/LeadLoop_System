import { STAGES, labelFor } from '../utils/constants.js';
import { formatDate } from '../utils/format.js';

export const StageBadge = ({ stage }) => (
  <span className={`badge stage-${stage}`}>{labelFor(STAGES, stage)}</span>
);

const DUE_LABELS = { overdue: 'Overdue', today: 'Due today', upcoming: 'Upcoming' };

/** The due state comes from the API, which knows the account's timezone. */
export function FollowUp({ lead }) {
  if (!lead.nextFollowUpOn) return <span className="muted">No date set</span>;
  return (
    <span className="follow-up">
      {formatDate(lead.nextFollowUpOn)}
      {lead.followUpStatus && (
        <span className={`badge due-${lead.followUpStatus}`}>{DUE_LABELS[lead.followUpStatus]}</span>
      )}
    </span>
  );
}
