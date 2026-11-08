import { useTranslation } from '@nocobase/i18n/client';
import { useTiptap, useTiptapState } from '@tiptap/react';
import { LinkIcon } from 'lucide-react';
import { type ReactElement, useState } from 'react';

import { Button } from '#components/ui/button';
import { Input } from '#components/ui/input';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '#components/ui/popover';

import { linkAddress } from './link-address.js';

/**
 * The toolbar's link: on selected words it makes them a link, with nothing selected it puts the address in as one, and
 * on a link it changes or removes it. Inside the editor's toolbar, as its own buttons are.
 */
export function LinkButton(): ReactElement {
  const { t } = useTranslation();
  const { editor } = useTiptap();
  const { active, enabled } = useTiptapState(
    ({ editor: current }) => ({
      active: current.isActive('link'),
      enabled: current.isEditable,
    }),
    (a, b) => a.active === b?.active && a.enabled === b?.enabled,
  );
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState('');
  const [invalid, setInvalid] = useState(false);
  const label = t('attachments.editor.link');

  function apply(): void {
    const href = linkAddress(typed);
    if (!href) {
      setInvalid(true);
      return;
    }
    const chain = editor.chain().focus().extendMarkRange('link');
    if (editor.state.selection.empty && !active)
      chain
        .insertContent({
          type: 'text',
          text: typed.trim(),
          marks: [{ type: 'link', attrs: { href } }],
        })
        .run();
    else chain.setLink({ href }).run();
    setOpen(false);
  }

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        if (next) {
          setTyped(
            active ? String(editor.getAttributes('link').href ?? '') : '',
          );
          setInvalid(false);
        }
        setOpen(next);
      }}
    >
      <PopoverTrigger
        render={
          <Button
            type='button'
            variant='ghost'
            size='icon-sm'
            disabled={!enabled}
            aria-label={label}
            aria-pressed={active}
            title={label}
            // As the toolbar's own buttons are, keeping the selection the link goes on.
            className="size-6 min-w-6 rounded-md px-0 text-muted-foreground aria-pressed:text-foreground [&_svg:not([class*='size-'])]:size-3.5"
            onMouseDown={(event) => event.preventDefault()}
          />
        }
      >
        <LinkIcon />
      </PopoverTrigger>
      <PopoverContent align='start' side='top' className='w-80 p-2'>
        <form
          className='flex flex-col gap-2'
          onSubmit={(event) => {
            event.preventDefault();
            apply();
          }}
        >
          <Input
            autoFocus
            aria-label={t('attachments.editor.linkAddress')}
            aria-invalid={invalid || undefined}
            placeholder='https://'
            value={typed}
            onChange={(event) => {
              setTyped(event.target.value);
              setInvalid(false);
            }}
          />
          {invalid ? (
            <p className='text-xs text-destructive'>
              {t('attachments.editor.linkInvalid')}
            </p>
          ) : null}
          <div className='flex justify-end gap-2'>
            {active ? (
              <Button
                type='button'
                variant='ghost'
                size='sm'
                onClick={() => {
                  editor
                    .chain()
                    .focus()
                    .extendMarkRange('link')
                    .unsetLink()
                    .run();
                  setOpen(false);
                }}
              >
                {t('attachments.editor.unlink')}
              </Button>
            ) : null}
            <Button type='submit' size='sm'>
              {t('attachments.editor.linkApply')}
            </Button>
          </div>
        </form>
      </PopoverContent>
    </Popover>
  );
}
