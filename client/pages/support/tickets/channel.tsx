import { useTranslation } from '@nocobase/i18n/client';
import { cn } from 'cn';
import {
  BracesIcon,
  FileTextIcon,
  MailIcon,
  SlackIcon,
  UserPenIcon,
} from 'lucide-react';
import type { ComponentType, ReactElement } from 'react';

import {
  BRAND_MARK_PATH,
  BRAND_MARK_TRANSLATE,
  BRAND_MARK_VIEW_BOX,
} from '#components/brand-mark-geometry';
import { Tooltip, TooltipContent, TooltipTrigger } from '#components/tooltip';

import type { TicketSource } from './types.js';

interface ChannelIconProps {
  readonly className?: string;
  readonly 'aria-hidden'?: 'true';
}

/** The portal is this product's own, so it wears the NocoBase mark. */
function PortalIcon(props: ChannelIconProps): ReactElement {
  return (
    <svg
      xmlns='http://www.w3.org/2000/svg'
      viewBox={BRAND_MARK_VIEW_BOX}
      fill='currentColor'
      {...props}
    >
      <g transform={BRAND_MARK_TRANSLATE}>
        <path d={BRAND_MARK_PATH} />
      </g>
    </svg>
  );
}

/**
 * Feishu's bird, in the shapes of its official mark, drawn in lines to sit among the other channels' icons. The drawing is
 * `new-lark` from ByteDance's IconPark (Apache-2.0); Feishu's own site offers its mark only as a bitmap.
 */
function FeishuIcon(props: ChannelIconProps): ReactElement {
  return (
    <svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 48 48' {...props}>
      <g fill='none'>
        <path
          stroke='currentColor'
          strokeLinecap='round'
          strokeLinejoin='round'
          strokeWidth='4'
          d='M17 29c4 0 8-2.066 11-5.593C36 14 41.424 16.817 44 18c-5.5 3-3.5 11.623-11 18c-4.618 3.926-9.506 5.014-14 5c-6.477-.02-12.138-3.236-15-5.594V17'
        />
        <path
          fill='currentColor'
          d='M5.648 15.867a2 2 0 1 0-3.296 2.266zM36.002 35.73a2 2 0 0 0-2.004-3.462zM2.352 18.133c2.892 4.206 8.447 10.011 14.535 14.09c3.047 2.044 6.33 3.723 9.562 4.51c3.246.789 6.596.71 9.553-1.002l-2.004-3.462c-1.793 1.038-4.005 1.209-6.603.577c-2.612-.636-5.454-2.05-8.282-3.945c-5.662-3.795-10.856-9.24-13.465-13.034z'
        />
        <path
          stroke='currentColor'
          strokeLinecap='round'
          strokeLinejoin='round'
          strokeWidth='4'
          d='M33.595 17c-.755-2.297-2.74-7.06-6-10h-16C15.217 10.676 23 16 27 24'
        />
      </g>
    </svg>
  );
}

/**
 * The same bird in Feishu's own colours, for where a channel is shown for itself. Traced from its site's favicon, not an
 * official file. These colours are the mark's, so they stay as they are in every theme.
 */
function FeishuColorIcon(props: ChannelIconProps): ReactElement {
  return (
    // Framed to the bird itself, not the favicon's square around it, so it sits centred wherever it is drawn.
    <svg xmlns='http://www.w3.org/2000/svg' viewBox='4 5.2 40 36' {...props}>
      <path
        fill='#00D6B9'
        d='M10.4 7.4H29.7C31.7 10 33.4 13.4 34.4 17C31 17.6 27.8 20.6 24.7 23.7C21.5 17.6 16 11.7 10.4 7.4Z'
      />
      <path
        fill='#3370FF'
        d='M4 17C8 21 14 25 20.4 28C24.2 29.8 28 30.9 31.9 30.9C34 30.9 36.2 30.6 38.3 29.9C35.5 35.5 27 38.9 17.6 38.9C12.5 38.9 7.8 37 4 34Z'
      />
      <path
        fill='#133C9A'
        d='M20.4 28C25 26.3 27.6 21.3 31 18.7C34.5 16 39.6 15.9 44 17.7C41.8 20.5 40.6 25.5 38.3 29.9C36.2 30.6 34 30.9 31.9 30.9C28 30.9 24.2 29.8 20.4 28Z'
      />
    </svg>
  );
}

/** Slack's mark in its own colours. */
function SlackColorIcon(props: ChannelIconProps): ReactElement {
  return (
    <svg
      xmlns='http://www.w3.org/2000/svg'
      viewBox='0 0 122.8 122.8'
      {...props}
    >
      <path
        fill='#E01E5A'
        d='M25.8 77.6c0 7.1-5.8 12.9-12.9 12.9S0 84.7 0 77.6s5.8-12.9 12.9-12.9h12.9v12.9zm6.5 0c0-7.1 5.8-12.9 12.9-12.9s12.9 5.8 12.9 12.9v32.3c0 7.1-5.8 12.9-12.9 12.9s-12.9-5.8-12.9-12.9V77.6z'
      />
      <path
        fill='#36C5F0'
        d='M45.2 25.8c-7.1 0-12.9-5.8-12.9-12.9S38.1 0 45.2 0s12.9 5.8 12.9 12.9v12.9H45.2zm0 6.5c7.1 0 12.9 5.8 12.9 12.9s-5.8 12.9-12.9 12.9H12.9C5.8 58.1 0 52.3 0 45.2s5.8-12.9 12.9-12.9h32.3z'
      />
      <path
        fill='#2EB67D'
        d='M97 45.2c0-7.1 5.8-12.9 12.9-12.9s12.9 5.8 12.9 12.9-5.8 12.9-12.9 12.9H97V45.2zm-6.5 0c0 7.1-5.8 12.9-12.9 12.9s-12.9-5.8-12.9-12.9V12.9C64.7 5.8 70.5 0 77.6 0s12.9 5.8 12.9 12.9v32.3z'
      />
      <path
        fill='#ECB22E'
        d='M77.6 97c7.1 0 12.9 5.8 12.9 12.9s-5.8 12.9-12.9 12.9-12.9-5.8-12.9-12.9V97h12.9zm0-6.5c-7.1 0-12.9-5.8-12.9-12.9s5.8-12.9 12.9-12.9h32.3c7.1 0 12.9 5.8 12.9 12.9s-5.8 12.9-12.9 12.9H77.6z'
      />
    </svg>
  );
}

/** WhatsApp's mark in its own green. */
function WhatsAppColorIcon(props: ChannelIconProps): ReactElement {
  return (
    <svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' {...props}>
      <path
        fill='#25D366'
        d='M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 0 1-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 0 1-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 0 1 2.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0 0 12.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 0 0 5.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 0 0-3.48-8.413Z'
      />
    </svg>
  );
}

/** WhatsApp's mark (Simple Icons, CC0), in the current colour like the other channels'. */
function WhatsAppIcon(props: ChannelIconProps): ReactElement {
  return (
    <svg focusable='false' viewBox='0 0 24 24' fill='currentColor' {...props}>
      <path d='M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 0 1-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 0 1-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 0 1 2.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0 0 12.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 0 0 5.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 0 0-3.48-8.413Z' />
    </svg>
  );
}

const DISCORD_MARK =
  'M20.317 4.3698a19.7913 19.7913 0 00-4.8851-1.5152.0741.0741 0 00-.0785.0371c-.211.3753-.4447.8648-.6083 1.2495-1.8447-.2762-3.68-.2762-5.4868 0-.1636-.3933-.4058-.8742-.6177-1.2495a.077.077 0 00-.0785-.037 19.7363 19.7363 0 00-4.8852 1.515.0699.0699 0 00-.0321.0277C.5334 9.0458-.319 13.5799.0992 18.0578a.0824.0824 0 00.0312.0561c2.0528 1.5076 4.0413 2.4228 5.9929 3.0294a.0777.0777 0 00.0842-.0276c.4616-.6304.8731-1.2952 1.226-1.9942a.076.076 0 00-.0416-.1057c-.6528-.2476-1.2743-.5495-1.8722-.8923a.077.077 0 01-.0076-.1277c.1258-.0943.2517-.1923.3718-.2914a.0743.0743 0 01.0776-.0105c3.9278 1.7933 8.18 1.7933 12.0614 0a.0739.0739 0 01.0785.0095c.1202.099.246.1981.3728.2924a.077.077 0 01-.0066.1276 12.2986 12.2986 0 01-1.873.8914.0766.0766 0 00-.0407.1067c.3604.698.7719 1.3628 1.225 1.9932a.076.076 0 00.0842.0286c1.961-.6067 3.9495-1.5219 6.0023-3.0294a.077.077 0 00.0313-.0552c.5004-5.177-.8382-9.6739-3.5485-13.6604a.061.061 0 00-.0312-.0286zM8.02 15.3312c-1.1825 0-2.1569-1.0857-2.1569-2.419 0-1.3332.9555-2.4189 2.157-2.4189 1.2108 0 2.1757 1.0952 2.1568 2.419 0 1.3332-.9555 2.4189-2.1569 2.4189zm7.9748 0c-1.1825 0-2.1569-1.0857-2.1569-2.419 0-1.3332.9554-2.4189 2.1569-2.4189 1.2108 0 2.1757 1.0952 2.1568 2.419 0 1.3332-.946 2.4189-2.1568 2.4189Z';

/** Discord's mark in its own blurple. */
function DiscordColorIcon(props: ChannelIconProps): ReactElement {
  return (
    <svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' {...props}>
      <path fill='#5865F2' d={DISCORD_MARK} />
    </svg>
  );
}

/** Discord's mark (Simple Icons, CC0), in the current colour like the other channels'. */
function DiscordIcon(props: ChannelIconProps): ReactElement {
  return (
    <svg focusable='false' viewBox='0 0 24 24' fill='currentColor' {...props}>
      <path d={DISCORD_MARK} />
    </svg>
  );
}

/** A plain drawing of Teams' mark in its colours: a person behind a lettered square. */
function TeamsColorIcon(props: ChannelIconProps): ReactElement {
  return (
    <svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' {...props}>
      <circle cx='19.5' cy='6.5' r='2.5' fill='#5059C9' />
      <circle cx='12.5' cy='5' r='3' fill='#7B83EB' />
      <path fill='#5059C9' d='M15 10h7.5a1 1 0 0 1 1 1v4.5a4 4 0 0 1-4 4H15z' />
      <rect x='1' y='7' width='14' height='14' rx='1.5' fill='#4B53BC' />
      <path fill='#fff' d='M4 10.5h8v1.8H9v6.2H7v-6.2H4z' />
    </svg>
  );
}

/** The same drawing in the current colour, like the other channels'. */
function TeamsIcon(props: ChannelIconProps): ReactElement {
  return (
    <svg focusable='false' viewBox='0 0 24 24' fill='currentColor' {...props}>
      <circle cx='19.5' cy='6.5' r='2.5' />
      <circle cx='12.5' cy='5' r='3' />
      <path d='M16 10h6.5a1 1 0 0 1 1 1v4.5a4 4 0 0 1-4 4H16z' />
      <path
        fillRule='evenodd'
        d='M2.5 7h11A1.5 1.5 0 0 1 15 8.5v11a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 1 19.5v-11A1.5 1.5 0 0 1 2.5 7zM4 10.5v1.8h3v6.2h2v-6.2h3v-1.8z'
      />
    </svg>
  );
}

// The bubbles' ink runs 2–22 across and 3–19.8 down: a square round its centre sets it in the middle of the line as
// the other marks are, where the 24-unit box left it 0.6 units high and small.
const WECHAT_VIEW_BOX = '1 0.4 22 22';

/** A plain drawing of WeChat's mark in its green: two speech bubbles. */
function WechatColorIcon(props: ChannelIconProps): ReactElement {
  return (
    <svg
      xmlns='http://www.w3.org/2000/svg'
      viewBox={WECHAT_VIEW_BOX}
      {...props}
    >
      <path
        fill='#07C160'
        d='M9.5 3C5.4 3 2 5.8 2 9.3c0 2 1.1 3.8 2.9 5l-.7 2.3 2.6-1.4c.9.3 1.8.4 2.7.4h.6a5.6 5.6 0 0 1-.2-1.5c0-3.3 3.1-6 7-6h.5C16.700 5.100 13.400 3 9.500 3zM7 8a1 1 0 1 1 0-2 1 1 0 0 1 0 2zm5 0a1 1 0 1 1 0-2 1 1 0 0 1 0 2z'
      />
      <path
        fill='#07C160'
        d='M22 14.100c0-2.800-2.700-5-6-5s-6 2.200-6 5 2.700 5 6 5c.7 0 1.300-.1 1.900-.3l1.900 1-.5-1.700c1.600-1 2.700-2.400 2.700-4zm-8-.8a.9.9 0 1 1 0-1.800.9.9 0 0 1 0 1.800zm4 0a.9.9 0 1 1 0-1.800.9.9 0 0 1 0 1.800z'
      />
    </svg>
  );
}

/** The same drawing in the current colour, like the other channels'. */
function WechatIcon(props: ChannelIconProps): ReactElement {
  return (
    <svg
      focusable='false'
      viewBox={WECHAT_VIEW_BOX}
      fill='currentColor'
      {...props}
    >
      <path d='M9.5 3C5.4 3 2 5.8 2 9.3c0 2 1.1 3.8 2.9 5l-.7 2.3 2.6-1.4c.9.3 1.8.4 2.7.4h.6a5.6 5.6 0 0 1-.2-1.5c0-3.3 3.1-6 7-6h.5C16.700 5.100 13.400 3 9.500 3zM7 8a1 1 0 1 1 0-2 1 1 0 0 1 0 2zm5 0a1 1 0 1 1 0-2 1 1 0 0 1 0 2z' />
      <path d='M22 14.100c0-2.800-2.700-5-6-5s-6 2.200-6 5 2.700 5 6 5c.7 0 1.300-.1 1.900-.3l1.900 1-.5-1.700c1.600-1 2.700-2.400 2.700-4zm-8-.8a.9.9 0 1 1 0-1.800.9.9 0 0 1 0 1.800zm4 0a.9.9 0 1 1 0-1.800.9.9 0 0 1 0 1.800z' />
    </svg>
  );
}

/** One entry per channel, so a new channel cannot go without its icon: the service's own logo, where it has one. */
const CHANNEL_ICONS: Readonly<
  Record<TicketSource, ComponentType<ChannelIconProps>>
> = {
  manual: UserPenIcon,
  email: MailIcon,
  portal: PortalIcon,
  api: BracesIcon,
  feishu: FeishuIcon,
  slack: SlackIcon,
  whatsapp: WhatsAppIcon,
  discord: DiscordIcon,
  teams: TeamsIcon,
  wechat: WechatIcon,
  form: FileTextIcon,
};

/** The channels with a mark of their own: Feishu's in its colours, ours as the application's header shows it. */
const COLORED_CHANNEL_ICONS: Partial<
  Record<TicketSource, ComponentType<ChannelIconProps>>
> = {
  feishu: FeishuColorIcon,
  portal: PortalIcon,
  slack: SlackColorIcon,
  whatsapp: WhatsAppColorIcon,
  discord: DiscordColorIcon,
  teams: TeamsColorIcon,
  wechat: WechatColorIcon,
};

/** A channel's icon alone, for beside its name. `colored` is where it stands for itself; among rows they stay grey. */
export function TicketChannelIcon({
  source,
  className,
  colored,
}: {
  readonly source: TicketSource;
  readonly className?: string;
  readonly colored?: boolean;
}): ReactElement {
  const mark = colored ? COLORED_CHANNEL_ICONS[source] : undefined;
  const Icon = mark ?? CHANNEL_ICONS[source];
  return (
    <Icon
      aria-hidden='true'
      className={cn(
        'size-3.5 shrink-0',
        mark ? 'text-foreground' : 'text-muted-foreground',
        className,
      )}
    />
  );
}

/**
 * The channels a customer writes in with no place of their own in them to name. A ticket staff entered by hand names
 * the mailbox it is answered from, as its conversation goes on there.
 */
const NO_PLACE: ReadonlySet<string> = new Set(['form', 'portal', 'api']);

/**
 * The channel a ticket came through: its mark alone, unfilled. Hovering or focusing it says which, and where in it the
 * ticket came from, a group or a mailbox, and a screen reader reads the same words. In a row that is a link, the link
 * keeps the one tab stop. `large` is sized to the line at the top of a ticket.
 */
export function TicketChannel({
  source,
  inLink,
  large,
  place,
}: {
  readonly source: TicketSource;
  readonly inLink?: boolean;
  readonly large?: boolean;
  /** Where in the channel it came from, such as a group's name or a mailbox: said with the channel under the pointer. */
  readonly place?: string | null;
}): ReactElement {
  const { t } = useTranslation();
  // A ticket's channel is a fact about that ticket, at its top and on its row alike: in the channel's own colours, as
  // tasks show their platforms' marks, and as the channel filter lists them.
  const mark = COLORED_CHANNEL_ICONS[source];
  const Icon = mark ?? CHANNEL_ICONS[source];
  const channel = t('tickets.sourceHint', {
    name: t(`tickets.source.${source}`),
  });
  // Where in the channel the customer wrote: a mail's mailbox, a chat's group. A ticket that came another way names
  // none, even with a mail thread of its own (a web form's, answered by mail, or one a merged ticket brought in): the
  // customer wrote to no mailbox there.
  const where = NO_PLACE.has(source) ? null : place;
  const name = where ? `${channel} · ${where}` : channel;
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <span
            // Where a ticket came from is said quietly, on its row and at its top alike: the channel's mark alone, no fill,
            // so it is not taken for the company's logo beside it nor weighs as the SLA's badge does. The place in it is
            // said under the pointer; the properties card writes it out.
            className={cn(
              'inline-flex shrink-0 items-center text-muted-foreground',
              // Out of a link the mark is pressed for its words: a few pixels round it count as it, as a finger
              // covers more than the mark. In a link, the link takes the press.
              !inLink &&
                "relative after:absolute after:-inset-2 after:content-['']",
            )}
            role='img'
            aria-label={name}
            tabIndex={inLink ? undefined : 0}
            data-channel={source}
          />
        }
      >
        <Icon
          aria-hidden='true'
          className={cn(
            'shrink-0',
            large ? 'size-4' : 'size-3.5',
            // A mark of its own (ours is drawn in the current colour) keeps the text's full colour, not the muted words'.
            mark && 'text-foreground',
            // The envelope stands a little high beside the number's digits: its outline is taller than their ink and
            // centred on the line, while the digits' ink sits lower, and its flap weighs on its upper half. Half a pixel
            // down sets the two on one centre line (measured against the digits' ink); the filled marks of the other
            // channels need nothing.
            source === 'email' && 'translate-y-[0.5px]',
          )}
        />
      </TooltipTrigger>
      <TooltipContent>{name}</TooltipContent>
    </Tooltip>
  );
}
