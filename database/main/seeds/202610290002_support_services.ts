import { defineSeed } from '@nocobase/db';

// An example service catalog, loaded only with sample data (`APP_SAMPLE_DATA=true`): the catalog is the provider's
// own, and an installation without it starts empty, its first service becoming the default. Each service is created
// only when no service has its unique name, so a repeated run never overwrites what an administrator changed.

const HOUR = 60;
const DAY = 24 * HOUR;
/** The working day below, 09:00–18:00. */
const WORKDAY = 9 * HOUR;

const always = {
  hoursMode: 'always',
  workDays: null,
  dayStart: null,
  dayEnd: null,
  timezone: null,
  warnPercent: 20,
};

// Monday to Friday, 09:00–18:00 China time: the SLA clock runs only then.
const workingHours = {
  hoursMode: 'custom',
  workDays: [1, 2, 3, 4, 5],
  dayStart: '09:00',
  dayEnd: '18:00',
  timezone: 'Asia/Shanghai',
  warnPercent: 20,
};

const services = [
  {
    id: 'service-standard',
    name: '标准支持',
    sort: 10,
    isDefault: true,
    ...workingHours,
    // Counted in working time only, so a day here is a working day.
    targets: {
      urgent: { firstResponse: HOUR, nextResponse: 2 * HOUR, resolution: WORKDAY },
      high: { firstResponse: 2 * HOUR, nextResponse: 4 * HOUR, resolution: 2 * WORKDAY },
      normal: { firstResponse: 4 * HOUR, nextResponse: WORKDAY, resolution: 3 * WORKDAY },
      low: { firstResponse: WORKDAY, nextResponse: 2 * WORKDAY, resolution: 5 * WORKDAY },
    },
  },
  {
    id: 'service-premium',
    name: '高级支持',
    sort: 20,
    isDefault: false,
    ...always,
    targets: {
      urgent: { firstResponse: 30, nextResponse: HOUR, resolution: 4 * HOUR },
      high: { firstResponse: HOUR, nextResponse: 2 * HOUR, resolution: DAY },
      normal: { firstResponse: 2 * HOUR, nextResponse: 4 * HOUR, resolution: 2 * DAY },
      low: { firstResponse: 4 * HOUR, nextResponse: 8 * HOUR, resolution: 3 * DAY },
    },
  },
];

export default defineSeed({
  name: '202610290002_support_services',
  sample: true,
  async run(context) {
    const now = new Date();
    const catalog = context.repository('services');
    const hasDefault = await catalog.exists({ filter: { isDefault: true } });
    for (const service of services) {
      if (await catalog.findOne({ filter: { name: service.name } })) continue;
      await catalog.createOne({
        values: {
          ...service,
          isDefault: service.isDefault && !hasDefault,
          enabled: true,
          createdAt: now,
          updatedAt: now,
        },
      });
    }
  },
});
