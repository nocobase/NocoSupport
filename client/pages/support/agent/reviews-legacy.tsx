import type { ReactElement } from 'react';
import { Navigate } from 'react-router';

/**
 * Route `/agent-reviews`: the reviews of the replies the automatic reply sent, which had a sidebar page of their own,
 * then a list on its card's page, until replies stopped being reviewed after sending (2026-11-30). It goes to that
 * card's page, so old links keep working.
 */
export default function LegacyReplyReviewsRedirect(): ReactElement {
  return <Navigate replace to='/agent-settings/results/customerAgent' />;
}
