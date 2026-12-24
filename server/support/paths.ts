// Where each item opens: the object's page as the recipient reaches it.
export const myTicketPath = (ticketId: string): string =>
  `/my-tickets/${ticketId}`;
export const allTicketsPath = (ticketId: string): string =>
  `/tickets/everything/${ticketId}`;
/** The approvals list sends the number on to the view the reader has. */
export const approvalPath = (number: string): string => `/approvals/${number}`;
export const taskPath = (taskId: string): string => `/tasks/mine/${taskId}`;
