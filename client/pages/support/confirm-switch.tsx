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

export interface ConfirmOff {
  readonly title: string;
  readonly description: string;
  /** The destructive button's label, such as Turn off or Disable. */
  readonly action: string;
}

/**
 * A switch that applies at once (T4.3) and asks before turning something off (I2; preset workflows design §3.3, §5.1):
 * while the question is open, and after Cancel, it stays on. While the save runs it shows where it is going, keeps
 * focus (read-only, `aria-disabled`, not `disabled`) and has a spinner beside it. The caller saves, says how it went
 * and re-reads; `onChange` resolves once the save settled, whatever its outcome.
 */
export function ConfirmSwitch({
  checked,
  editable = true,
  label,
  labelledBy,
  describedBy,
  confirmOff,
  onChange,
  id,
}: {
  readonly checked: boolean;
  /** Without it the value reads as text (On / Off by default). */
  readonly editable?: boolean;
  /** Its accessible name when no visible label names it. */
  readonly label?: string;
  readonly labelledBy?: string;
  readonly describedBy?: string;
  /** Turning off asks this first; without it, off applies at once too. */
  readonly confirmOff?: ConfirmOff;
  readonly onChange: (checked: boolean) => Promise<unknown>;
  readonly id?: string;
}): ReactElement {
  const { t } = useTranslation();
  const [target, setTarget] = useState<boolean | null>(null);
  const [asking, setAsking] = useState(false);
  const switchRef = useRef<HTMLButtonElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const busy = target !== null;

  function run(next: boolean): void {
    setTarget(next);
    void onChange(next).finally(() => setTarget(null));
  }

  if (!editable)
    return (
      <span id={id} className='text-sm text-muted-foreground'>
        {checked ? t('workflowPresets.on') : t('workflowPresets.off')}
      </span>
    );

  return (
    <span className='inline-flex min-h-7 items-center gap-2'>
      {busy ? (
        <Spinner
          className='size-4 text-muted-foreground'
          aria-label={t('actions.saving')}
        />
      ) : null}
      <Switch
        id={id}
        ref={switchRef}
        aria-label={label}
        aria-labelledby={labelledBy}
        aria-describedby={describedBy}
        aria-disabled={busy || undefined}
        readOnly={busy}
        checked={target ?? checked}
        className={cn(busy && 'opacity-50')}
        onCheckedChange={(next: boolean) => {
          if (busy) return;
          if (!next && confirmOff) setAsking(true);
          else run(next);
        }}
      />
      {confirmOff ? (
        <AlertDialog open={asking} onOpenChange={setAsking}>
          <AlertDialogContent
            initialFocus={cancelRef}
            // Back to the switch, unless the save already replaced it (a 403 turns it into text and its owner moves
            // focus itself).
            finalFocus={() =>
              switchRef.current?.isConnected ? switchRef.current : false
            }
          >
            <AlertDialogHeader>
              <AlertDialogTitle>{confirmOff.title}</AlertDialogTitle>
              <AlertDialogDescription>
                {confirmOff.description}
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
                {confirmOff.action}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      ) : null}
    </span>
  );
}
