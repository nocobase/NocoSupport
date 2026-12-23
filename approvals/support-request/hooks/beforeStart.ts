import { defineHook } from '@nocobase/app-plugin-approvals/hooks';
import type { Values } from '../approval-env';

/**
 * Every business approval belongs to a ticket: the ticket page starts it with `refKey` `ticket:<number>`. The applicant
 * must be able to view the ticket, which must not be merged; its number and title are kept on the document.
 */
export default defineHook<Values, 'beforeStart'>({
  id: 'link-ticket',
  title: 'hook.link.title',
  description: 'hook.link.title',
  kind: 'compute',
  async run(ctx) {
    if (!ctx.document.refKey)
      return ctx.reject({ message: ctx.t('error.noTicket') });
    const ticket = (await ctx.fn('support.approvalTicket', {
      refKey: ctx.document.refKey,
    })) as { number: number; title: string; merged: boolean } | null;
    if (!ticket) return ctx.reject({ message: ctx.t('error.ticketGone') });
    if (ticket.merged)
      return ctx.reject({ message: ctx.t('error.ticketMerged') });
    return { set: { ticketNumber: ticket.number, ticketTitle: ticket.title } };
  },
});
