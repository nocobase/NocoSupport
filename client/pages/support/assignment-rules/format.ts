import { useTranslation } from '@nocobase/i18n/client';
import { useMemo } from 'react';

import type { AssignmentRule } from './types.js';

/** A rule's conditions and people in words (preset workflows design §5.1, §11.4). */
export function useRuleFormat() {
  const { t, i18n } = useTranslation();
  const language = i18n.language;
  return useMemo(() => {
    const separator = t('tickets.activity.separator');
    const weekday = (iso: number) =>
      new Intl.DateTimeFormat(language, { weekday: 'short' }).format(
        // 2024-01-01 was a Monday: ISO weekday n is that date + n - 1.
        new Date(2024, 0, iso),
      );
    const person = (assignee: AssignmentRule['assignees'][number]) =>
      `${assignee.name ?? t('assignmentRules.unknownPerson')}${
        assignee.enabled ? '' : t('assignmentRules.disabledPerson')
      }`;
    return {
      weekday,
      /** One line per condition kind; "Any ticket" when there is none. */
      conditions: (rule: AssignmentRule): string[] => {
        const lines: string[] = [];
        if (rule.services.length)
          lines.push(
            t('assignmentRules.cond.service', {
              names: rule.services.map((item) => item.name).join(separator),
            }),
          );
        if (rule.tags.length)
          lines.push(
            t('assignmentRules.cond.tags', {
              names: rule.tags.map((item) => item.name).join(separator),
            }),
          );
        if (rule.sources.length)
          lines.push(
            t('assignmentRules.cond.source', {
              names: rule.sources
                .map((source) => t(`assignmentRules.source.${source}`))
                .join(separator),
            }),
          );
        if (rule.priorities.length)
          lines.push(
            t('assignmentRules.cond.priority', {
              names: rule.priorities
                .map((priority) => t(`services.priority.${priority}`))
                .join(separator),
            }),
          );
        if (rule.timeWindow)
          lines.push(
            t('assignmentRules.cond.window', {
              days: rule.timeWindow.weekdays.map(weekday).join(separator),
              from: rule.timeWindow.from,
              to: rule.timeWindow.to,
              zone: rule.timeWindow.timezone,
            }),
          );
        return lines.length ? lines : [t('assignmentRules.any')];
      },
      /** Whom the rule assigns, as the Assign to column says it. */
      assignTo: (rule: AssignmentRule): string => {
        const names = rule.assignees.map(person).join(separator);
        switch (rule.strategy) {
          case 'fixed':
            return t('assignmentRules.strategy.fixed', { name: names });
          case 'roundRobin':
            return t('assignmentRules.strategy.roundRobin', { names });
          case 'leastLoad':
            return t('assignmentRules.strategy.leastLoad', { names });
        }
      },
    };
  }, [language, t]);
}
