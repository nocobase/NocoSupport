// A lifecycle's saved parameters. The store keeps one complete revision per definition, every group in it, which
// a record freezes when it is created; the settings pages still show and save one group at a time, so a group's save
// writes the whole revision with the other groups as they stand.

import {
  configurationGroup,
  normalizeParameterValues,
  type JsonObject,
  type LifecycleParameterStore,
  type ParameterGroup,
  type ParameterVersion,
} from '@nocobase/lifecycle';

/** Every stored lifecycle parameter of this application lives in this one scope. */
export const LIFECYCLE_PARAMETER_SCOPE = 'default';

/** What a configured lifecycle says of its parameters: its name, its defaults and the groups that edit them. */
export interface ConfiguredLifecycle {
  readonly name: string;
  readonly parameters: object;
  readonly groups: readonly ParameterGroup[];
}

/** The definition's saved revision, complete; undefined until a group of it is saved. */
export function savedConfiguration(
  store: LifecycleParameterStore,
  lifecycle: string,
  transaction?: unknown,
): Promise<ParameterVersion | undefined> {
  return store.readConfiguration(
    LIFECYCLE_PARAMETER_SCOPE,
    lifecycle,
    transaction,
  );
}

/** A group's own fields out of a complete set of values, the definition's defaults where a field is absent. */
export function groupValues(
  lifecycle: ConfiguredLifecycle,
  group: ParameterGroup,
  values: Readonly<Record<string, unknown>> | undefined,
): Record<string, unknown> {
  const defaults = lifecycle.parameters as Record<string, unknown>;
  return Object.fromEntries(
    Object.keys(group.fields).map((key) => [
      key,
      values && Object.hasOwn(values, key) ? values[key] : defaults[key],
    ]),
  );
}

/**
 * Saves one group: the definition's next revision holds the group as given and every other group as the revision
 * read holds it. `expectedRevision` is the definition's, so a save of another group since it was read conflicts too.
 */
export function saveGroup(
  store: LifecycleParameterStore,
  lifecycle: ConfiguredLifecycle,
  group: ParameterGroup,
  input: {
    readonly values: JsonObject;
    readonly expectedRevision: number;
    readonly requestId: string;
    readonly actorId: string;
    readonly at: string;
  },
  transaction: unknown,
): Promise<ParameterVersion> {
  // The group's own rules first, so a field of another group or an invalid value is refused as the group's.
  const own = normalizeParameterValues(group, input.values);
  return (async () => {
    const current = await savedConfiguration(
      store,
      lifecycle.name,
      transaction,
    );
    const whole = configurationGroup(lifecycle.name, lifecycle.groups);
    const defaults = lifecycle.parameters as Record<string, unknown>;
    const values = Object.fromEntries(
      Object.keys(whole.fields).map((key) => [
        key,
        Object.hasOwn(own, key)
          ? own[key]
          : current && Object.hasOwn(current.values, key)
            ? current.values[key]
            : defaults[key],
      ]),
    ) as JsonObject;
    return store.save(
      {
        scope: LIFECYCLE_PARAMETER_SCOPE,
        group: whole,
        values,
        expectedRevision: input.expectedRevision,
        requestId: input.requestId,
        actorId: input.actorId,
        at: input.at,
      },
      transaction,
    );
  })();
}
