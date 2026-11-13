// The shapes the form request endpoints answer (server/routes/support/web-form.ts).

/** Waiting for a person, made into a ticket, or ignored. */
export type FormRequestState = 'pending' | 'converted' | 'ignored';

export interface FormRequest {
  readonly id: string;
  readonly name: string;
  readonly email: string;
  readonly company: string | null;
  readonly title: string;
  /** The start of what was asked, on one line. */
  readonly preview: string;
  readonly createdAt: string;
  readonly state: FormRequestState;
  /** When a person made it a ticket or ignored it, and who. */
  readonly decidedAt: string | null;
  readonly decidedBy: { readonly id: string; readonly name: string } | null;
  /** The ticket it became. */
  readonly ticket: {
    readonly id: string;
    readonly number: number;
    readonly title: string;
  } | null;
}

export interface FormRequestDetail extends FormRequest {
  readonly description: string;
  readonly ticketId: string | null;
  readonly match: {
    readonly contact: { readonly id: string; readonly name: string };
    readonly company: { readonly id: string; readonly name: string };
  } | null;
}
