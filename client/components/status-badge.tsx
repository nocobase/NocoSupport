import type { ComponentProps, ReactElement } from 'react';
import { cn } from 'cn';
import { Badge } from '#components/ui/badge';

// Colour alone marks a label: no border (the outline variant's is cleared below).
const tones = {
  neutral: 'bg-muted text-muted-foreground',
  info: 'bg-primary/8 text-primary',
  warning: 'bg-(--status-warning-background) text-(--status-warning)',
  success: 'bg-(--status-success-background) text-(--status-success)',
  // A state that is already wrong, such as a breached deadline: stronger than `warning`, still text first.
  danger: 'bg-destructive/10 text-destructive',
};

/**
 * Quiet semantic status labels; reserve solid primary fills for actions. `size='sm'` is the small badge, for a status
 * beside a title or on a dense card (`data-size` in `client/styles.css`).
 */
export function StatusBadge({
  tone = 'neutral',
  size,
  className,
  ...props
}: Omit<ComponentProps<typeof Badge>, 'variant'> & {
  readonly tone?: keyof typeof tones;
  readonly size?: 'sm';
}): ReactElement {
  return (
    <Badge
      {...props}
      data-size={size}
      variant='outline'
      className={cn('border-transparent', tones[tone], className)}
    />
  );
}
