import type { AppClientRoutePageDefinition } from '@nocobase/app-client';
import type { ReactElement } from 'react';

type Loader = NonNullable<AppClientRoutePageDefinition['componentLoader']>;

/**
 * A page of the Agents plugin, kept to the column the pages of the agents' section have. The plugin's pages fill the
 * page and take no option for their width, so it is set from outside on the plugin's own `section`, as `./models.tsx`
 * does (`settingsPage` in `../settings-layout.ts`, written out because the classes have to stand in the source). The
 * wrapper takes no box of its own (`contents`). A covering child page renders its content where it stands, inside the
 * layer the application opens for it, so the same wrapper reaches it. Should the plugin take a width, this goes.
 */
export function inSettingsColumn(loader: Loader | undefined): Loader {
  if (!loader) throw new Error('The Agents plugin page has no component.');
  return async () => {
    const loaded = await loader();
    const Page = loaded.default;
    function PluginPage(): ReactElement {
      return (
        <div className='contents [&>section]:mx-auto [&>section]:max-w-5xl'>
          <Page />
        </div>
      );
    }
    return { ...loaded, default: PluginPage };
  };
}
