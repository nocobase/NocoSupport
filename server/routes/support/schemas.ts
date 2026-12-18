import { z } from 'zod';

import {
  COMPANY_STATUSES,
  COMPANY_TYPES,
  EMPLOYEE_RANGES,
  GENDERS,
  INDUSTRIES,
  PRIORITIES,
  COMPANY_INTRO_MAX,
  nameWidth,
  RECORD_NAME_MAX,
  SERVICE_NAME_MAX,
  SERVICE_TERM_STATUSES,
  SHORT_NAME_MAX,
  TARGET_KINDS,
} from '../../support/values.js';
import {
  NameWithin,
  Order,
  Page,
  PageSize,
  Search,
  Version,
} from './shared.js';

// Request and response schemas of the customers feature's endpoints.

const Id = z.string().min(1).max(64);
const Optional = <T extends z.ZodType>(schema: T) =>
  schema.nullable().optional();
const Url = z
  .string()
  .trim()
  .max(2048)
  .regex(
    /^https?:\/\/[^\s]+$/i,
    'Enter a URL starting with http:// or https://.',
  );
const Day = z.iso.date();

const UserRef = z.object({ id: z.string(), name: z.string() });
const Named = z.object({ id: z.string(), name: z.string() });

// Companies

export const CompanyType = z.enum(COMPANY_TYPES);
export const CompanyStatus = z.enum(COMPANY_STATUSES);
export const Industry = z.enum(INDUSTRIES);
export const EmployeeRange = z.enum(EMPLOYEE_RANGES);

export const CompanyParams = z.object({ companyId: Id });

export const ListCompaniesQuery = z.object({
  page: Page,
  pageSize: PageSize,
  q: Search,
  type: CompanyType.optional(),
  status: CompanyStatus.optional(),
  ownerId: Id.optional(),
  service: z.enum(['active', 'expiring', 'expired', 'none']).optional().meta({
    description:
      'Where the company’s service stands today, as `service.state` reads it. Ignored without `support.companyServices` `view`.',
  }),
  // Free-text columns (name, short name) do not sort: the database does not order Chinese by pinyin.
  sort: z
    .enum([
      'attention',
      'openTickets',
      'lastTicketActivity',
      'owner',
      'type',
      'industry',
      'status',
      'updatedAt',
    ])
    .default('updatedAt')
    .meta({
      description:
        "`attention` puts the companies with the most SLA-breached open tickets first, then the most at risk, then the most open tickets, then the latest updated; `openTickets` orders by the number of open tickets, most first; `lastTicketActivity` puts the company whose tickets changed most recently first, then those without tickets, the latest updated first. These three count only the tickets the caller may view, and fall back to the latest updated without ticket `view`; `order=asc` turns each round. `owner` orders by the owner's name as Chinese readers order names (by pinyin), then the latest updated first. `type`, `industry` and `status` sort by their code; companies without a type or industry come last.",
    }),
  order: Order,
});

/** ISO 4217 codes a company's annual revenue may be in: a fixed list until the application has a currency setting. */
export const CURRENCIES = [
  'CNY',
  'USD',
  'EUR',
  'HKD',
  'JPY',
  'GBP',
  'SGD',
  'AUD',
  'CAD',
  'KRW',
] as const;
const Currency = z.enum(CURRENCIES);
/**
 * An annual revenue: a whole amount of up to sixteen digits, as text or a number. It sizes a customer, so it has no
 * fractions; the column keeps two decimal places, which stay zero.
 */
const Revenue = z.union([
  z
    .number()
    .int()
    .min(0)
    // A number is exact up to here; larger amounts are sent as text.
    .max(Number.MAX_SAFE_INTEGER),
  z
    .string()
    .trim()
    .regex(/^\d{1,16}$/u, 'Enter a whole amount of up to 16 digits.'),
]);
const LinkedIn = z.string().trim().max(2048);
const RecordName = NameWithin(RECORD_NAME_MAX, 255);
/** A company's introduction, counted as a name is, and may be empty. */
const CompanyIntro = z
  .string()
  .max(COMPANY_INTRO_MAX * 4)
  .refine(
    (text) => nameWidth(text) <= COMPANY_INTRO_MAX,
    `At most ${COMPANY_INTRO_MAX} characters.`,
  );
const ShortName = NameWithin(SHORT_NAME_MAX);

export const CreateCompanyInput = z.strictObject({
  name: RecordName,
  shortName: Optional(ShortName),
  type: Optional(CompanyType),
  industry: Optional(Industry),
  country: Optional(z.string().regex(/^[A-Z]{2}$/)),
  // A subdivision of `country`, by its ISO 3166-2 code (checked by the route).
  state: Optional(z.string().trim().max(100)),
  city: Optional(z.string().trim().max(100)),
  address: Optional(z.string().trim().max(255)),
  website: Optional(Url),
  // Checked by the route as an update's are.
  linkedin: Optional(LinkedIn),
  employees: Optional(EmployeeRange),
  annualRevenue: Optional(Revenue),
  currency: Optional(Currency),
  description: Optional(CompanyIntro),
  ownerId: Id,
});

export const UpdateCompanyInput = z.strictObject({
  version: Version,
  name: RecordName.optional(),
  shortName: Optional(ShortName),
  type: Optional(CompanyType),
  industry: Optional(Industry),
  country: Optional(z.string().regex(/^[A-Z]{2}$/)),
  // A subdivision of `country`, by its ISO 3166-2 code (checked by the route).
  state: Optional(z.string().trim().max(100)),
  city: Optional(z.string().trim().max(100)),
  address: Optional(z.string().trim().max(255)),
  website: Optional(Url),
  // A LinkedIn company or page address, checked by the route and kept as https://www.linkedin.com/company/<name>.
  linkedin: Optional(LinkedIn),
  employees: Optional(EmployeeRange),
  // Saved together: an amount needs its currency (checked by the route).
  annualRevenue: Optional(Revenue),
  currency: Optional(Currency),
  description: Optional(CompanyIntro),
  ownerId: Id.optional(),
  status: CompanyStatus.optional(),
  shareTickets: z.boolean().optional(),
});

/** A company's logo: an uploaded image, read with the company's `view`. */
export const CompanyLogo = z
  .object({
    fileId: z.string(),
    mimeType: z.string(),
    contentUrl: z.string().meta({
      description:
        'Where the image is read, with the application’s base path; for whoever may view the company.',
    }),
    updatedAt: z.iso.datetime(),
  })
  .meta({ ref: 'SupportCompanyLogo' });

export const SetCompanyLogoInput = z.strictObject({
  fileId: z.string().min(1).max(64).meta({
    description:
      'The caller’s own unattached upload (`POST /supportFiles/uploadOne`): a PNG, JPEG, WebP or GIF image of at most 2 MB.',
  }),
});

export const CompanySummary = z
  .object({
    id: z.string(),
    name: z.string(),
    shortName: z.string().nullable().meta({
      description:
        'What the team calls the company, shown where space is tight; null shows the name.',
    }),
    logo: CompanyLogo.nullable().meta({
      description: 'Null when the company has no logo.',
    }),
    type: CompanyType.nullable(),
    industry: Industry.nullable(),
    country: z.string().nullable(),
    state: z.string().nullable(),
    city: z.string().nullable(),
    ownerId: z.string(),
    owner: UserRef.nullable(),
    status: CompanyStatus,
    updatedAt: z.iso.datetime(),
  })
  .meta({ ref: 'SupportCompanySummary' });

/** A company's open tickets on the list, as far as the caller may view tickets. */
export const CompanyTicketStats = z
  .object({
    openTickets: z
      .number()
      .int()
      .meta({ description: 'Tickets not done: pending or paused.' }),
    breachedTickets: z.number().int().meta({
      description:
        'Open tickets with a response or resolution overdue, not counting a reply already given late.',
    }),
    atRiskTickets: z.number().int().meta({
      description:
        'Open tickets past their SLA warning time and not yet breached.',
    }),
    urgentTickets: z
      .number()
      .int()
      .meta({ description: 'Open tickets of urgent priority.' }),
    lastTicketActivityAt: z.iso.datetime().nullable().meta({
      description:
        'When any of its tickets, open or done, last changed; null when it has none.',
    }),
  })
  .meta({ ref: 'SupportCompanyTicketStats' });

/** Where a company's service stands today, from its service terms. */
export const CompanyServiceSummary = z
  .object({
    state: z.enum(['active', 'expiring', 'expired', 'none']).meta({
      description:
        '`active`: a term covers today; `expiring`: the covered time (a term and the terms that follow on without a gap) ends within the `reminders` setting’s `serviceExpiringDays`; `expired`: only past terms; `none`: no term, or only terms not started.',
    }),
    endsAt: Day.nullable().meta({
      description:
        'The last day covered (`active`, `expiring`) or the last day of the latest past term (`expired`); null for `none`.',
    }),
    services: z.string().array().meta({
      description:
        'The names of the services in effect (`active`, `expiring`) or of the latest past term (`expired`), the strictest urgent resolution target first; empty for `none`.',
    }),
  })
  .meta({ ref: 'SupportCompanyServiceSummary' });

export const CompanyListItem = CompanySummary.extend({
  ticketStats: CompanyTicketStats.nullable().meta({
    description: 'Null when the caller may not view tickets.',
  }),
  service: CompanyServiceSummary.nullable().meta({
    description: "Null when the caller may not view the company's services.",
  }),
}).meta({ ref: 'SupportCompanyListItem' });

export const Company = CompanySummary.extend({
  address: z.string().nullable(),
  website: z.string().nullable(),
  linkedin: z.string().nullable().meta({
    description:
      'The company’s LinkedIn page, as https://www.linkedin.com/company/<name> (a school or showcase page keeps its kind); one saved earlier may be as it was typed.',
  }),
  employees: EmployeeRange.nullable(),
  annualRevenue: z.string().nullable().meta({
    description:
      'A whole amount as decimal text with two zero decimals, such as `"35000000.00"`, in `currency`.',
  }),
  currency: Currency.nullable(),
  description: z.string().nullable(),
  shareTickets: z.boolean(),
  createdAt: z.iso.datetime(),
  version: z.number().int(),
}).meta({ ref: 'SupportCompany' });

export const CompanyDetail = Company.extend({
  contactCount: z
    .number()
    .int()
    .nullable()
    .meta({ description: 'Null when the caller may not view contacts.' }),
  portalContactCount: z.number().int().nullable().meta({
    description:
      'The contacts who can sign in to the customer portal; null when the caller may not view contacts.',
  }),
  serviceCount: z.number().int().nullable().meta({
    description: "Null when the caller may not view the company's services.",
  }),
  ticketCount: z
    .number()
    .int()
    .nullable()
    .meta({ description: 'Null when the caller may not view tickets.' }),
  can: z.object({ edit: z.boolean(), delete: z.boolean() }),
}).meta({ ref: 'SupportCompanyDetail' });

export const CompanyOptionsQuery = z.object({
  q: Search,
  limit: z.coerce.number().int().min(1).max(20).default(20),
});

// Contacts

export const Gender = z.enum(GENDERS);

export const ContactParams = z.object({ contactId: Id });

export const ListContactsQuery = z.object({
  page: Page,
  pageSize: PageSize,
  q: Search,
  companyId: Id.optional(),
  employed: z.enum(['true', 'false']).optional(),
  portalAccess: z.enum(['true', 'false']).optional().meta({
    description: 'Whether the contact can sign in to the customer portal.',
  }),
  userIds: z
    .string()
    .regex(/^[^,]{1,64}(,[^,]{1,64}){0,99}$/u)
    .optional()
    .meta({
      description:
        'Comma-separated portal account ids, at most 100: the contacts those accounts belong to (user management lists customer accounts with their company).',
    }),
  // Free-text columns (name, job title, email, phone) do not sort: the database does not order Chinese by pinyin.
  sort: z.enum(['primary', 'employed', 'updatedAt']).default('updatedAt').meta({
    description:
      '`primary` and `employed` sort `false` before `true` when `asc`; `desc` lists primary or employed contacts first.',
  }),
  order: Order,
});

const Email = z.string().trim().toLowerCase().max(320).pipe(z.email());
const Phone = z.string().trim().max(64);

export const CreateContactInput = z.strictObject({
  name: RecordName,
  companyId: Id,
  phone: Optional(Phone),
  email: Optional(Email),
  jobTitle: Optional(z.string().trim().max(255)),
  gender: Gender.optional(),
  primary: z.boolean().optional(),
  ownerId: Optional(Id),
  portalAccess: z.boolean().optional(),
  portalPassword: z.string().min(8).max(128).optional().meta({
    description:
      'With `portalAccess`: the initial password staff chose; without it one is generated.',
  }),
});

export const UpdateContactInput = z.strictObject({
  version: Version,
  name: RecordName.optional(),
  phone: Optional(Phone),
  email: Optional(Email),
  jobTitle: Optional(z.string().trim().max(255)),
  gender: Gender.optional(),
  employed: z.boolean().optional(),
  primary: z.boolean().optional(),
  ownerId: Id.optional(),
  portalAccess: z.boolean().optional(),
});

export const ContactSummary = z
  .object({
    id: z.string(),
    name: z.string(),
    companyId: z.string(),
    company: Named.extend({
      shortName: z.string().nullable(),
      logo: CompanyLogo.nullable().meta({
        description: 'Null when the company has no logo.',
      }),
    }).nullable(),
    phone: z.string().nullable(),
    email: z.string().nullable(),
    jobTitle: z.string().nullable(),
    // Shown in a company's contact list beside the name.
    gender: Gender,
    employed: z.boolean(),
    primary: z.boolean(),
    portalAccess: z.boolean(),
    // Who can sign in to the customer portal, for the lists; the contact itself adds its account and initial password.
    portal: z.object({
      enabled: z.boolean().meta({
        description: 'The contact can sign in to the customer portal now.',
      }),
      userId: z.string().nullable().meta({
        description: 'The contact’s portal account, kept when access is off.',
      }),
      lastSignInAt: z.iso.datetime().nullable().meta({
        description:
          'When the latest session still open began; null when none is (signed out, or access reset).',
      }),
    }),
    updatedAt: z.iso.datetime(),
  })
  .meta({ ref: 'SupportContactSummary' });

/** A contact as the contacts list shows it, with the open tickets it raised. */
export const ContactListItem = ContactSummary.extend({
  ticketStats: CompanyTicketStats.nullable().meta({
    description:
      'The open tickets the contact raised, counting only those the caller may view; null when the caller may not view tickets.',
  }),
}).meta({ ref: 'SupportContactListItem' });

export const Contact = ContactSummary.extend({
  gender: Gender,
  ownerId: z.string(),
  owner: UserRef.nullable(),
  portalAccess: z.boolean(),
  portal: z
    .object({
      enabled: z.boolean().meta({
        description: 'The contact can sign in to the customer portal now.',
      }),
      userId: z.string().nullable().meta({
        description: 'The contact’s portal account, kept when access is off.',
      }),
      lastSignInAt: z.iso.datetime().nullable().meta({
        description:
          'When the latest session still open began; null when none is (signed out, or access reset).',
      }),
      initialPassword: z.string().optional().meta({
        description:
          'Only in the response that turned access on: the generated password, shown once and never again.',
      }),
    })
    .meta({ ref: 'SupportContactPortal' }),
  createdAt: z.iso.datetime(),
  version: z.number().int(),
}).meta({ ref: 'SupportContact' });

export const PortalPassword = z
  .object({
    password: z.string().meta({
      description: 'The new password, shown once and never again.',
    }),
  })
  .meta({ ref: 'SupportPortalPassword' });

export const ContactDetail = Contact.extend({
  can: z.object({ edit: z.boolean(), delete: z.boolean() }),
  // The group channels connected and on, each offered for matching someone there to this contact.
  channelsOn: z.array(z.string()),
  // Who this contact is in group channels: each is matched to them when they write there, and can be let go.
  channelPeople: z.array(
    z.object({
      id: z.string(),
      provider: z.string(),
      name: z.string().nullable(),
      createdAt: z.string(),
    }),
  ),
}).meta({ ref: 'SupportContactDetail' });

export const UpdatedContact = z.object({
  data: Contact,
  previousPrimary: Named.nullable().meta({
    description:
      'The contact that stopped being the primary contact, when this update made another one primary.',
  }),
});

// A company's services

export const ServiceTermStatus = z.enum(SERVICE_TERM_STATUSES);

export const CompanyServiceParams = z.object({ companyServiceId: Id });

export const CreateCompanyServiceInput = z.strictObject({
  serviceId: Id,
  startDate: Day,
  endDate: Day,
});

export const UpdateCompanyServiceInput = z.strictObject({
  version: Version,
  serviceId: Id.optional(),
  startDate: Day.optional(),
  endDate: Day.optional(),
});

export const CompanyService = z
  .object({
    id: z.string(),
    companyId: z.string(),
    serviceId: z.string(),
    service: Named.nullable(),
    startDate: Day,
    endDate: Day,
    status: ServiceTermStatus,
    updatedAt: z.iso.datetime(),
    version: z.number().int(),
  })
  .meta({ ref: 'SupportCompanyService' });

export const ServiceOption = Named.meta({ ref: 'SupportServiceOption' });

// The service catalog

export const ServiceParams = z.object({ serviceId: Id });

const Minutes = z
  .number()
  .int()
  .min(1)
  .max(366 * 24 * 60)
  .nullable();
const TargetRow = z.strictObject(
  Object.fromEntries(TARGET_KINDS.map((kind) => [kind, Minutes])) as Record<
    (typeof TARGET_KINDS)[number],
    typeof Minutes
  >,
);
export const SlaTargets = z.strictObject(
  Object.fromEntries(
    PRIORITIES.map((priority) => [priority, TargetRow]),
  ) as Record<(typeof PRIORITIES)[number], typeof TargetRow>,
);

const HourMinute = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const HoursMode = z.enum(['always', 'custom']);

export const ServiceInput = z.strictObject({
  name: NameWithin(SERVICE_NAME_MAX),
  description: Optional(z.string().trim().max(255)),
  // Omitted, a new service goes last and an edited one keeps its place; the catalog's order changes through
  // `POST /services/reorder`.
  sort: z.number().int().min(-100000).max(100000).optional(),
  enabled: z.boolean(),
  isDefault: z.boolean(),
  hoursMode: HoursMode,
  workDays: z
    .array(z.number().int().min(1).max(7))
    .max(7)
    .nullable()
    .optional(),
  dayStart: HourMinute.nullable().optional(),
  dayEnd: HourMinute.nullable().optional(),
  timezone: z.string().max(64).nullable().optional(),
  warnBefore: SlaTargets.meta({
    description:
      'Minutes before each target to warn, null for no warning; shorter than its target, and null where the target is.',
  }),
  targets: SlaTargets,
});

export const UpdateServiceInput = ServiceInput.extend({ version: Version });

/** Every service in the new order, each with the version that was read; all move or none does. */
export const ReorderServicesInput = z.strictObject({
  order: z
    .array(z.strictObject({ id: Id, version: Version }))
    .min(1)
    .max(500),
});

export const ListServicesQuery = z.object({
  q: Search,
  sort: z.enum(['sort', 'updatedAt', 'companyCount']).default('sort'),
  order: z.enum(['asc', 'desc']).default('asc'),
});

export const Service = z
  .object({
    id: z.string(),
    name: z.string(),
    description: z.string().nullable(),
    sort: z.number().int(),
    enabled: z.boolean(),
    isDefault: z.boolean(),
    hoursMode: HoursMode,
    workDays: z.array(z.number().int()).nullable(),
    dayStart: z.string().nullable(),
    dayEnd: z.string().nullable(),
    timezone: z.string().nullable(),
    warnBefore: SlaTargets,
    targets: SlaTargets,
    companyCount: z.number().int(),
    updatedAt: z.iso.datetime(),
    version: z.number().int(),
  })
  .meta({ ref: 'SupportService' });

// Assignees

export const SubdivisionsQuery = z.object({
  country: z.string().regex(/^[A-Z]{2}$/),
});

export const Subdivision = z
  .object({
    code: z.string().meta({ description: 'ISO 3166-2, such as `CN-32`.' }),
    name: z.string().meta({ description: 'The English name.' }),
  })
  .meta({ ref: 'SupportSubdivision' });

export const AssigneesQuery = z.object({
  q: Search,
  limit: z.coerce.number().int().min(1).max(500).default(50).meta({
    description:
      'At most this many people; a select that lists everyone asks for up to 500.',
  }),
});
/** A permission set's title as stored: its own words, or a translation the client resolves. */
const RoleTitle = z.union([
  z.string(),
  z.object({ key: z.string(), ns: z.string() }),
]);
export const Assignee = UserRef.extend({
  roles: z
    .array(z.object({ key: z.string(), title: RoleTitle.nullable() }))
    .meta({
      description:
        'The permission sets assigned to the person directly, by key, with their titles (shown beside a name, as in the mention list).',
    }),
}).meta({ ref: 'SupportAssignee' });
