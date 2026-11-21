import { useTranslation } from '@nocobase/i18n/client';
import { ClockIcon, ScrollTextIcon, WorkflowIcon, ZapIcon } from 'lucide-react';
import type { ReactElement } from 'react';
import { Link } from 'react-router';

import { Badge } from '#components/ui/badge';

/**
 * How each thing the agents do is carried out, as the server does it (`server/providers/support-agents/service.ts`):
 * the skills it follows, and whether it is one call to the model (`call`) or a run that looks things up first and then
 * answers (`run`: search terms from the model, the searches, then the answer). When it runs is copy, under
 * `agentSettings.facts.when`. A capability that changes its skill or its way of running changes here too.
 */
const CAPABILITY_FACTS = {
  triage: { skills: ['ticket-triage'], mode: 'call' },
  translate: {
    skills: ['message-translation', 'reply-translation'],
    mode: 'call',
  },
  nextStep: { skills: ['ticket-brief'], mode: 'call' },
  investigation: { skills: ['ticket-investigation'], mode: 'run' },
  followUp: { skills: ['follow-up'], mode: 'call' },
  grouping: { skills: ['ticket-grouping'], mode: 'call' },
  customerAgent: { skills: ['customer-reply'], mode: 'run' },
  review: { skills: ['reply-review'], mode: 'call' },
  insights: { skills: ['weekly-insight'], mode: 'call' },
} as const;
export type Capability = keyof typeof CAPABILITY_FACTS;

/** `GET /supportAgentSkills`: where each skill is in the skill library. */
export interface SkillPlace {
  readonly slug: string;
  readonly skillId: string;
}

/**
 * Under a capability's description, a row of what it rests on: each skill it follows as a badge that opens it in the
 * skill library, where it is read and edited (one the library has no place for is a badge that opens nothing); how it
 * is carried out, with what that means on hover; and when it runs.
 */
export function CapabilityFacts({
  capability,
  places,
}: {
  readonly capability: Capability;
  readonly places: readonly SkillPlace[];
}): ReactElement {
  const { t } = useTranslation();
  const { skills, mode } = CAPABILITY_FACTS[capability];
  const ModeIcon = mode === 'run' ? WorkflowIcon : ZapIcon;
  return (
    <div
      data-capability-facts={capability}
      className='flex flex-wrap items-center gap-x-2 gap-y-1 pt-1 text-xs text-muted-foreground'
    >
      {skills.map((slug) => {
        const place = places.find((entry) => entry.slug === slug);
        const name = t(`agentProcess.skills.${slug}`);
        return (
          <Badge
            key={slug}
            variant='outline'
            title={t('agentSettings.facts.skill', { name })}
            render={
              place ? <Link to={`/skills/${place.skillId}`} /> : undefined
            }
          >
            <ScrollTextIcon data-icon='inline-start' aria-hidden='true' />
            {name}
          </Badge>
        );
      })}
      <Badge
        variant='secondary'
        title={t(`agentSettings.facts.modeHints.${mode}`)}
      >
        <ModeIcon data-icon='inline-start' aria-hidden='true' />
        {t(`agentSettings.facts.modes.${mode}`)}
      </Badge>
      <span className='inline-flex items-center gap-1'>
        <ClockIcon className='size-3 shrink-0' aria-hidden='true' />
        {t(`agentSettings.facts.when.${capability}`)}
      </span>
    </div>
  );
}
