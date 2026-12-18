import type { DemoContent } from '../../../server/support/demo/content/types.js';

// Account setup still goes through the importer, including every password,
// both knowledge spaces and a real portal ticket for the read-only check.
// The complete story and all its dependent records run in support-demo-data.
export function accountStory(content: DemoContent): DemoContent {
  return {
    ...content,
    tickets: content.tickets
      .filter((ticket) => ticket.source === 'portal')
      .slice(0, 1),
    tasks: [],
    groupings: [],
    insight: undefined,
    approvals: [],
    mails: [],
    formRequests: [],
  };
}
