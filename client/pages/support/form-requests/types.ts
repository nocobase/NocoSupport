// The shapes the form request endpoints answer (server/routes/support/web-form.ts).

export interface FormRequest {
  readonly id: string;
  readonly name: string;
  readonly email: string;
  readonly company: string | null;
  readonly title: string;
  readonly createdAt: string;
}

export interface FormRequestDetail extends FormRequest {
  readonly description: string;
  readonly state: string;
  readonly ticketId: string | null;
  readonly match: {
    readonly contact: { readonly id: string; readonly name: string };
    readonly company: { readonly id: string; readonly name: string };
  } | null;
}
