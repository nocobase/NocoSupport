// Where each item opens: the object's page as the recipient reaches it.
export const myTicketPath = (ticketId: string): string =>
  `/my-tickets/${ticketId}`;
export const allTicketsPath = (ticketId: string): string =>
  `/tickets/everything/${ticketId}`;
export const taskPath = (taskId: string): string => `/tasks/mine/${taskId}`;
export const myApprovalPath = (approvalId: string): string =>
  `/approvals/mine/${approvalId}`;
export const approverApprovalPath = (approvalId: string): string =>
  `/approvals/approver/${approvalId}`;
