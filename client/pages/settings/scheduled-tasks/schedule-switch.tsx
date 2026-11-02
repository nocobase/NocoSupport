import { useTranslation } from '@nocobase/i18n/client';
import { type ReactElement, useRef, useState } from 'react';

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '#components/ui/alert-dialog';
import { Spinner } from '#components/ui/spinner';
import { Switch } from '#components/ui/switch';
import { cn } from 'cn';

import { type Schedule, useScheduleWords } from './model.js';

/**
 * A schedule's Enabled switch (inbox design §9.4). Turning it off asks first (a pause is a disable, I2): while the question
 * is open and after Cancel the switch stays on. Turning it on resumes at once. While the call runs the switch shows where
 * it is going, keeps focus (read-only, `aria-disabled`) and has a spinner beside it.
 */
export function ScheduleSwitch({
  schedule,
  onToggle,
}: {
  readonly schedule: Schedule;
  /** Resolves once the call settled, whatever its outcome. */
  readonly onToggle: (schedule: Schedule, enabled: boolean) => Promise<void>;
}): ReactElement {
  const { t } = useTranslation();
  const words = useScheduleWords();
  const title = words.title(schedule);
  const [target, setTarget] = useState<boolean | null>(null);
  const [asking, setAsking] = useState(false);
  const switchRef = useRef<HTMLButtonElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const busy = target !== null;

  function run(enabled: boolean): void {
    setTarget(enabled);
    void onToggle(schedule, enabled).finally(() => setTarget(null));
  }

  return (
    <div className='flex min-h-7 items-center gap-2'>
      <Switch
        ref={switchRef}
        aria-label={t('scheduledTasks.enable', { title })}
        aria-disabled={busy || undefined}
        readOnly={busy}
        checked={target ?? schedule.enabled}
        className={cn(busy && 'opacity-50')}
        onCheckedChange={(next: boolean) => {
          if (busy) return;
          if (next) run(true);
          else setAsking(true);
        }}
      />
      {busy ? (
        <Spinner
          className='size-4 text-muted-foreground'
          aria-label={t('actions.saving')}
        />
      ) : null}
      <AlertDialog open={asking} onOpenChange={setAsking}>
        <AlertDialogContent initialFocus={cancelRef} finalFocus={switchRef}>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {t('scheduledTasks.pause.title', { title })}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {t('scheduledTasks.pause.description')}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel ref={cancelRef}>
              {t('actions.cancel')}
            </AlertDialogCancel>
            <AlertDialogAction
              variant='destructive'
              onClick={() => {
                setAsking(false);
                run(false);
              }}
            >
              {t('scheduledTasks.pause.confirm')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
