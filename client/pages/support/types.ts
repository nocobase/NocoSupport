import type {
  CompanyStatus,
  CompanyType,
  EmployeeRange,
  Gender,
  Industry,
  ServiceTermStatus,
  SlaTargets,
} from './values.js';

// The shapes the customers endpoints answer (server/routes/support/schemas.ts). Ids are strings; datetimes are
// RFC 3339 strings and calendar dates `YYYY-MM-DD`. Every record carries the `version` a PATCH sends back.

export interface Named {
  readonly id: string;
  readonly name: string;
}

export interface ListMeta {
  readonly page: number;
  readonly pageSize: number;
  /** The number of matching records on all pages. */
  readonly total: number;
}

export interface ListBody<T> {
  readonly data: T[];
  readonly meta: ListMeta;
}

export interface RecordAbilities {
  readonly edit: boolean;
  readonly delete: boolean;
}

/** A company's logo: an uploaded image, read by whoever may view the company. */
export interface CompanyLogo {
  readonly fileId: string;
  readonly mimeType: string;
  /** Where the image is read, with the application's base path. */
  readonly contentUrl: string;
  readonly updatedAt: string;
}

export interface CompanySummary {
  readonly id: string;
  readonly name: string;
  /** What the team calls the company; null shows the name. */
  readonly shortName: string | null;
  /** Null, or absent from an older answer, when the company has no logo. */
  readonly logo?: CompanyLogo | null;
  readonly type: CompanyType | null;
  readonly industry: Industry | null;
  readonly country: string | null;
  readonly state: string | null;
  readonly city: string | null;
  readonly ownerId: string;
  readonly owner: Named | null;
  readonly status: CompanyStatus;
  readonly updatedAt: string;
}

/** A company's open tickets, as far as the viewer may view tickets (`GET /companies`). */
export interface CompanyTicketStats {
  /** Tickets not done: pending or paused. */
  readonly openTickets: number;
  readonly breachedTickets: number;
  /** Past the SLA warning time and not breached. */
  readonly atRiskTickets: number;
  readonly urgentTickets: number;
  /** When any of its tickets last changed; null when it has none. */
  readonly lastTicketActivityAt: string | null;
}

export type CompanyServiceState = 'active' | 'expiring' | 'expired' | 'none';

/** A row of the company list: the company, its open tickets and where its service stands. */
export interface CompanyListItem extends CompanySummary {
  /** Null (or absent) when the viewer may not view tickets. */
  readonly ticketStats?: CompanyTicketStats | null;
  /** Null (or absent) when the viewer may not view the company's services. */
  readonly service?: {
    readonly state: CompanyServiceState;
    /** `YYYY-MM-DD`: the last day covered, or of the latest past term; null for `none`. */
    readonly endsAt: string | null;
    /** The services' names, the strictest first; empty for `none`. */
    readonly services: readonly string[];
  } | null;
}

export interface Company extends CompanySummary {
  readonly address: string | null;
  readonly website: string | null;
  /** The company's LinkedIn page, as typed. */
  readonly linkedin: string | null;
  /** Two decimals, such as `"35000000.00"`, in `currency`. */
  readonly annualRevenue: string | null;
  /** An ISO 4217 code. */
  readonly currency: string | null;
  readonly employees: EmployeeRange | null;
  readonly description: string | null;
  readonly shareTickets: boolean;
  readonly createdAt: string;
  readonly version: number;
}

export interface CompanyDetail extends Company {
  /** Null when the viewer may not view contacts. */
  readonly contactCount: number | null;
  /** Contacts who can sign in to the customer portal; null when the viewer may not view contacts. */
  readonly portalContactCount?: number | null;
  /** Null when the viewer may not view the company's services. */
  readonly serviceCount: number | null;
  /** Null when the viewer may not view tickets. */
  readonly ticketCount?: number | null;
  /** Tasks linked to the company's tickets; null without tasks `view`. */
  readonly taskCount?: number | null;
  readonly can: RecordAbilities;
}

export interface ContactSummary {
  readonly id: string;
  readonly name: string;
  readonly companyId: string;
  readonly company:
    | (Named & {
        /** What the contact list shows first, the full name under it; the full name alone when there is none. */
        readonly shortName: string | null;
        /** Null, or absent from an older answer, when the company has no logo. */
        readonly logo?: CompanyLogo | null;
      })
    | null;
  readonly phone: string | null;
  readonly email: string | null;
  readonly jobTitle: string | null;
  readonly employed: boolean;
  readonly primary: boolean;
  readonly portalAccess: boolean;
  /** Whether the contact can sign in to the customer portal now, and when its latest open session began. */
  readonly portal: ContactPortalSummary;
  readonly updatedAt: string;
  /** The open tickets the contact raised, on the contact list; null when the viewer may not view tickets. */
  readonly ticketStats?: CompanyTicketStats | null;
}

export interface ContactPortalSummary {
  readonly enabled: boolean;
  readonly lastSignInAt: string | null;
}

export interface Contact extends ContactSummary {
  readonly gender: Gender;
  readonly ownerId: string;
  readonly owner: Named | null;
  /** The contact's customer portal account (portal design §3.7). */
  readonly portal: ContactPortalSummary & {
    readonly userId: string | null;
    /** Only in the response that turned access on: shown once, never kept. */
    readonly initialPassword?: string;
  };
  readonly createdAt: string;
  readonly version: number;
}

export interface ContactDetail extends Contact {
  readonly can: RecordAbilities;
  /** The group channels connected and on, each offered for matching someone there to this contact. */
  readonly channelsOn?: readonly string[];
  /** Who this contact is in group channels, each matched to them when they wrote there. */
  readonly channelPeople?: readonly ChannelPerson[];
}

export interface ChannelPerson {
  readonly id: string;
  /** The channel, a ticket source such as `feishu`. */
  readonly provider: string;
  /** The name the channel gave them when they were matched. */
  readonly name: string | null;
  readonly createdAt: string;
}

export interface CompanyService {
  readonly id: string;
  readonly companyId: string;
  readonly serviceId: string;
  readonly service: Named | null;
  readonly startDate: string;
  readonly endDate: string;
  readonly status: ServiceTermStatus;
  readonly updatedAt: string;
  readonly version: number;
}

export interface Service {
  readonly id: string;
  readonly name: string;
  readonly description: string | null;
  readonly sort: number;
  readonly enabled: boolean;
  readonly isDefault: boolean;
  readonly hoursMode: 'always' | 'custom';
  /** ISO weekdays, 1 Monday to 7 Sunday; null for 7×24. */
  readonly workDays: number[] | null;
  readonly dayStart: string | null;
  readonly dayEnd: string | null;
  readonly timezone: string | null;
  /** Minutes before each target to warn, null for no warning. */
  readonly warnBefore: SlaTargets;
  readonly targets: SlaTargets;
  /** How many companies use the service. */
  readonly companyCount: number;
  readonly updatedAt: string;
  readonly version: number;
}

/** What a list passes to the overlays it opens: the create dialog and the record's drawer or page. */
export interface ListOutletContext {
  /** Refreshes the list in the background. */
  readonly reload: () => void;
  /** Called after the record was deleted from its drawer or page: refreshes, then moves focus to the search box. */
  readonly afterDelete: () => void;
}

/** What the contact drawer reads from the view behind it, besides the list's functions. */
export interface ContactsOutletContext extends ListOutletContext {
  /** Set by a company's Contacts tab: a new contact belongs to that company, shown and not chosen (design I-2). */
  /** With its owner, whom a new contact belongs to unless another is chosen. */
  readonly fixedCompany?: Named & { readonly owner: Named | null };
}

/** What the company page passes to its tabs, and each tab to the overlays it opens. */
export interface CompanyPageOutletContext {
  readonly company: CompanyDetail;
  /** Refreshes the company, for its tab counts, and the list behind it. */
  readonly reloadCompany: () => void;
  /** Moves focus to the company's name, where it goes after a tab's row is deleted (the tabs have no search box). */
  readonly focusTitle: () => void;
  /** The Attachments tab says how many files it holds, for the tab's count (attachments design §3.8). */
  readonly reportFiles: (count: number) => void;
}

/**
 * What the Tickets and Tasks tabs read from the record page around them: the company's page, or a contact's, which
 * adds the contact. Their lists then show the contact's tickets and the tasks linked to them, and a new ticket is the
 * contact's. The company page's context is one.
 */
export interface RecordTabsContext {
  readonly company: Named;
  /** Set by a contact's page: the tabs are the contact's. */
  readonly contact?: Named;
  /** Refreshes the record, for its tab counts, and the list behind it. */
  readonly reloadCompany: () => void;
  /** Moves focus to the record's name, where it goes after a tab's row is deleted. */
  readonly focusTitle: () => void;
}

/** What the add and edit dialogs of a company's services read from the tab behind them. */
export interface CompanyServicesOutletContext extends CompanyPageOutletContext {
  readonly reloadServices: () => void;
}
