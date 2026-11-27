import type { Tooltip as TooltipPrimitive } from '@base-ui/react/tooltip';
import {
  createContext,
  type MouseEvent,
  type ReactElement,
  useCallback,
  useContext,
  useMemo,
  useState,
} from 'react';

import {
  Tooltip as TooltipRoot,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger as TooltipTriggerPrimitive,
} from '#components/ui/tooltip';

/**
 * The application's tooltip: the shadcn primitive's parts, but one a tap also opens. A tooltip opens under a pointer or
 * on keyboard focus, neither of which a touch screen has, so a hint on a badge, an icon or a cut-off value never
 * showed on a phone. Here a press on a trigger that does nothing of its own (not a button, a link or another control,
 * nor inside one) opens it, and a press elsewhere closes it. A trigger that does something keeps doing it: a tap on a
 * button presses the button, a tap in a link follows it.
 *
 * Import `Tooltip`, `TooltipTrigger`, `TooltipContent` and `TooltipProvider` from here, never from
 * `#components/ui/tooltip`; `tests/client/tooltip.test.tsx` holds every file to it.
 */

/** What a press does by itself, so a tap must not be taken from it. */
const INTERACTIVE = [
  'a[href]',
  'button',
  'input',
  'select',
  'textarea',
  'summary',
  'label',
  '[contenteditable="true"]',
  '[role="button"]',
  '[role="link"]',
  '[role="menuitem"]',
  '[role="menuitemcheckbox"]',
  '[role="menuitemradio"]',
  '[role="option"]',
  '[role="tab"]',
  '[role="checkbox"]',
  '[role="radio"]',
  '[role="switch"]',
  '[role="combobox"]',
].join(',');

function pressable(element: Element | null | undefined): boolean {
  return Boolean(element?.closest(INTERACTIVE));
}

type ChangeDetails = TooltipPrimitive.Root.ChangeEventDetails;

/** Opens the tooltip for a press on its trigger. */
const TapContext = createContext<((event: MouseEvent<Element>) => void) | null>(
  null,
);

function Tooltip({
  open: openProp,
  defaultOpen = false,
  onOpenChange,
  ...props
}: TooltipPrimitive.Root.Props): ReactElement {
  const [ownOpen, setOwnOpen] = useState(defaultOpen);
  const open = openProp ?? ownOpen;
  const change = useCallback(
    (next: boolean, details: ChangeDetails) => {
      // The primitive closes a tooltip when its trigger is pressed; a trigger that does nothing else keeps it open, as
      // the press is how a touch screen opens it.
      if (
        !next &&
        details.reason === 'trigger-press' &&
        !pressable(details.trigger)
      )
        return;
      onOpenChange?.(next, details);
      if (details.isCanceled) return;
      if (openProp === undefined) setOwnOpen(next);
    },
    [onOpenChange, openProp],
  );

  const tap = useCallback(
    (event: MouseEvent<Element>) => {
      const trigger = event.currentTarget;
      if (pressable(trigger) || open) return;
      // As the primitive says a change, so a caller's `onOpenChange` may cancel it, as a value that fits cancels its
      // tooltip (`TruncatedText`).
      let canceled = false;
      const details = {
        reason: 'trigger-press',
        event: event.nativeEvent,
        trigger,
        cancel: () => {
          canceled = true;
        },
        allowPropagation: () => {},
        get isCanceled() {
          return canceled;
        },
        isPropagationAllowed: false,
      } as unknown as ChangeDetails;
      onOpenChange?.(true, details);
      if (canceled) return;
      if (openProp === undefined) setOwnOpen(true);
    },
    [onOpenChange, open, openProp],
  );

  return (
    <TapContext.Provider value={tap}>
      <TooltipRoot {...props} open={open} onOpenChange={change} />
    </TapContext.Provider>
  );
}

function TooltipTrigger({
  onClick,
  onPointerUp,
  ...props
}: TooltipPrimitive.Trigger.Props): ReactElement {
  const tap = useContext(TapContext);
  const handlers = useMemo(
    () => ({
      // A finger lifted opens it at once. A touch screen's click is not to be counted on here: iOS sends none for an
      // element it does not take to be clickable, nor when something changed under the finger first.
      onPointerUp: (event: Parameters<NonNullable<typeof onPointerUp>>[0]) => {
        onPointerUp?.(event);
        if (event.pointerType === 'touch') tap?.(event);
      },
      // A mouse's click, or a touch screen's that came after all, which finds it already open.
      onClick: (event: Parameters<NonNullable<typeof onClick>>[0]) => {
        onClick?.(event);
        tap?.(event);
      },
    }),
    [onClick, onPointerUp, tap],
  );
  return <TooltipTriggerPrimitive {...props} {...handlers} />;
}

export { Tooltip, TooltipTrigger, TooltipContent, TooltipProvider };
