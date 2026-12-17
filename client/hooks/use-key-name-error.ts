import { useEffect, useRef, useState, type RefObject } from 'react';

/**
 * Moves the plugin form's name error under the name field. The plugin's form hook keeps one error for the whole form;
 * an empty name, and a name the server refuses (`INVALID_NAME`), both give `nameMessage`, so that message is the name
 * field's and any other stays the form's. Submitting with an empty name focuses the field, as does a refusal from the
 * server; typing in the field takes the error off until the next submit.
 */
export function useKeyNameError({
  name,
  error,
  nameMessage,
}: {
  readonly name: string;
  readonly error: string | undefined;
  readonly nameMessage: string;
}): {
  readonly nameRef: RefObject<HTMLInputElement | null>;
  readonly nameError: string | undefined;
  readonly formError: string | undefined;
  readonly beforeSubmit: () => void;
  readonly nameEdited: () => void;
} {
  const nameRef = useRef<HTMLInputElement>(null);
  const [edited, setEdited] = useState(false);
  const isNameError = error === nameMessage;
  const nameError = isNameError && !edited ? nameMessage : undefined;
  useEffect(() => {
    if (nameError) nameRef.current?.focus();
  }, [nameError]);
  return {
    nameRef,
    nameError,
    formError: isNameError ? undefined : error,
    beforeSubmit: () => {
      setEdited(false);
      if (!name.trim()) nameRef.current?.focus();
    },
    nameEdited: () => setEdited(true),
  };
}
