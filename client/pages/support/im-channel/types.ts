// The shapes the group channels' endpoints answer alike (server/routes/support/im-groups.ts).

export interface ImGroup {
  readonly id: string;
  readonly chatId: string;
  readonly name: string | null;
  readonly external: boolean;
  readonly company: { readonly id: string; readonly name: string } | null;
  readonly contact: { readonly id: string; readonly name: string } | null;
  readonly locale: 'zh-CN' | 'en-US';
  readonly waiting: number;
  readonly failed: number;
  readonly createdAt: string;
}

export interface ImOutletContext {
  readonly reload: () => void;
  readonly groups: readonly ImGroup[] | undefined;
}
