import { type ReactElement, type ReactNode, useEffect, useRef } from 'react';

/**
 * Why a form's save failed, above its first field (guideline T3.6). It takes the focus when it appears, as a
 * `FeedbackForm`'s own message does: the Save of a long form is far below, and the message would otherwise come up
 * out of view. Render it only while there is a failure, and clear that when the next save starts, so a second failure
 * is brought into view too.
 */
export function FormFailure({
  message,
  children,
}: {
  readonly message?: string;
  /** In place of `message`, for a failure with words or an action of its own; it brings its own `role='alert'`. */
  readonly children?: ReactNode;
}): ReactElement {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.focus();
  }, []);
  return (
    <div
      ref={ref}
      tabIndex={-1}
      className='text-sm text-destructive outline-none'
    >
      {children ?? <p role='alert'>{message}</p>}
    </div>
  );
}
