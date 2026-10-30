import { defineSeed } from '@nocobase/db';

// The service catalog a new installation starts with. Each service is created only when no service has its unique
// name, so a repeated run never overwrites what an administrator changed.

const HOUR = 60;
const DAY = 24 * HOUR;

const always = {
  hoursMode: 'always',
  workDays: null,
  dayStart: null,
  dayEnd: null,
  timezone: null,
  warnPercent: 20,
};

const services = [
  {
    id: 'service-standard',
    name: '标准支持',
    sort: 10,
    isDefault: true,
    ...always,
    targets: {
      urgent: { firstResponse: HOUR, nextResponse: 2 * HOUR, resolution: DAY },
      high: { firstResponse: 2 * HOUR, nextResponse: 4 * HOUR, resolution: 2 * DAY },
      normal: { firstResponse: 4 * HOUR, nextResponse: 8 * HOUR, resolution: 3 * DAY },
      low: { firstResponse: DAY, nextResponse: 2 * DAY, resolution: 5 * DAY },
    },
  },
  {
    id: 'service-premium',
    name: '高级支持',
    sort: 20,
    isDefault: false,
    ...always,
    targets: {
      urgent: { firstResponse: 30, nextResponse: HOUR, resolution: 8 * HOUR },
      high: { firstResponse: HOUR, nextResponse: 2 * HOUR, resolution: DAY },
      normal: { firstResponse: 2 * HOUR, nextResponse: 4 * HOUR, resolution: 2 * DAY },
      low: { firstResponse: 4 * HOUR, nextResponse: 8 * HOUR, resolution: 3 * DAY },
    },
  },
];

export default defineSeed({
  name: '202610290002_support_services',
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
