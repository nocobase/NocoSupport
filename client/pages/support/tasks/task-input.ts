import { inlineFileIds } from '../attachments/inline-files.js';
export interface NewTaskInput {
  /** Absent when the task follows an issue: then it is the issue's. */
  readonly title?: string;
  readonly description?: string | null;
  readonly externalUrl?: string;
  readonly externalRepo?: string;
  readonly externalPlatform?: string;
  /** The person on the platform a new issue is given to, by their id there. */
  readonly externalAssignee?: string;
  readonly ownerId: string;
  readonly dueAt: string | null;
  readonly ticketIds?: readonly string[];
  readonly fileIds?: readonly string[];
}

export function taskInput({
  following,
  opening,
  platform,
  issueUrl,
  repo,
  assignee,
  title,
  description,
  noFiles,
  ids,
  tickets,
  ownerId,
  dueAt,
}: {
  following: boolean;
  opening: boolean;
  platform: string;
  issueUrl: string;
  repo: string;
  assignee: { readonly id: string } | null;
  title: string;
  description: string;
  noFiles: boolean;
  ids: readonly string[];
  tickets: readonly { readonly id: string }[];
  ownerId: string;
  dueAt: string | null;
}): NewTaskInput {
  const linked = {
    ownerId,
    dueAt,
    ...(tickets.length
      ? { ticketIds: tickets.map((ticket) => ticket.id) }
      : {}),
  };
  if (following)
    return {
      externalUrl: issueUrl.trim(),
      externalPlatform: platform,
      ...linked,
    };
  const inline = inlineFileIds(description);
  const fileIds = ids.filter((id) => inline.has(id));
  return {
    title: title.trim(),
    description: description.trim() ? description : null,
    ...(opening
      ? {
          externalRepo: repo.trim(),
          externalPlatform: platform,
          ...(assignee ? { externalAssignee: assignee.id } : {}),
        }
      : {}),
    ...linked,
    ...(fileIds.length && !noFiles ? { fileIds } : {}),
  };
}
