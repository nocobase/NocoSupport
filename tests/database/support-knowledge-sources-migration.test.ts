import path from 'node:path';

import { describeMigration } from '@nocobase/app-testing/server';
import type { MigrationSource } from '@nocobase/db';
import { expect } from 'vitest';

const sources: readonly MigrationSource[] = [
  {
    packageName: 'support-knowledge-sources-test',
    directory: path.resolve(
      import.meta.dirname,
      '../../database/main/migrations',
    ),
  },
];

describeMigration('202611090010_create_support_knowledge_sources', {
  sources,
  up: async ({ connection }) => {
    const now = new Date();
    await connection.query
      .insertInto('supportKnowledgeSources')
      .values({
        id: 'source-1',
        title: 'Docs',
        url: 'https://docs.example.com/sitemap.xml',
        kind: 'sitemap',
        pathPrefix: '/guide/',
        frequency: 'daily',
        enabled: true,
        folderId: null,
        authorId: 'user-1',
        status: 'idle',
        createdAt: now,
        updatedAt: now,
      })
      .execute();
    await connection.query
      .insertInto('supportKnowledgePages')
      .values({
        id: 'page-1',
        sourceId: 'source-1',
        url: 'https://docs.example.com/guide/a',
        docId: null,
        title: 'A',
        lastSeenAt: now,
        createdAt: now,
      })
      .execute();
    const row = await connection.query
      .selectFrom('supportKnowledgeSources')
      .selectAll()
      .executeTakeFirst();
    expect(row).toMatchObject({ pageCount: 0, failedCount: 0 });
  },
  down: async ({ connection }) => {
    for (const table of ['supportKnowledgeSources', 'supportKnowledgePages'])
      await expect(
        connection.query.selectFrom(table).select('id').execute(),
      ).rejects.toThrow();
  },
});

describeMigration('202611090020_add_support_knowledge_source_progress', {
  sources,
  up: async ({ connection }) => {
    const now = new Date();
    // Up runs again after the rollback, over the row the first run left.
    const id = `source-${now.getTime()}-${Math.random()}`;
    await connection.query
      .insertInto('supportKnowledgeSources')
      .values({
        id,
        title: 'Docs',
        url: 'https://docs.example.com/',
        kind: 'sitemap',
        frequency: 'daily',
        enabled: true,
        authorId: 'user-1',
        status: 'syncing',
        syncTotal: 202,
        syncDone: 40,
        createdAt: now,
        updatedAt: now,
      })
      .execute();
    const row = await connection.query
      .selectFrom('supportKnowledgeSources')
      .select(['syncTotal', 'syncDone'])
      .where('id', '=', id)
      .executeTakeFirst();
    expect(row).toEqual({ syncTotal: 202, syncDone: 40 });
  },
  down: async ({ connection }) => {
    await expect(
      connection.query
        .selectFrom('supportKnowledgeSources')
        .select('syncTotal')
        .execute(),
    ).rejects.toThrow();
  },
});

describeMigration('202611090040_add_support_knowledge_page_menu_order', {
  sources,
  up: async ({ connection }) => {
    const now = new Date();
    // Up runs again after the rollback, over the row the first run left.
    const id = `page-${now.getTime()}-${Math.random()}`;
    await connection.query
      .insertInto('supportKnowledgePages')
      .values({
        id,
        sourceId: 'source-1',
        url: 'https://docs.example.com/guide/b',
        docId: null,
        title: 'B',
        menuOrder: 3,
        lastSeenAt: now,
        createdAt: now,
      })
      .execute();
    const row = await connection.query
      .selectFrom('supportKnowledgePages')
      .select(['menuOrder'])
      .where('id', '=', id)
      .executeTakeFirst();
    expect(row).toEqual({ menuOrder: 3 });
  },
  down: async ({ connection }) => {
    await expect(
      connection.query
        .selectFrom('supportKnowledgePages')
        .select('menuOrder')
        .execute(),
    ).rejects.toThrow();
  },
});

describeMigration('202611090050_add_support_knowledge_source_exclusions', {
  sources,
  up: async ({ connection }) => {
    const now = new Date();
    // Up runs again after the rollback, over the row the first run left.
    const id = `source-${now.getTime()}-${Math.random()}`;
    await connection.query
      .insertInto('supportKnowledgeSources')
      .values({
        id,
        title: 'Docs',
        url: 'https://docs.example.com/',
        kind: 'sitemap',
        excludePaths: '/zh-CN/\n/ja-JP/',
        frequency: 'daily',
        enabled: true,
        authorId: 'user-1',
        status: 'idle',
        createdAt: now,
        updatedAt: now,
      })
      .execute();
    const row = await connection.query
      .selectFrom('supportKnowledgeSources')
      .select(['excludePaths'])
      .where('id', '=', id)
      .executeTakeFirst();
    expect(row).toEqual({ excludePaths: '/zh-CN/\n/ja-JP/' });
  },
  down: async ({ connection }) => {
    await expect(
      connection.query
        .selectFrom('supportKnowledgeSources')
        .select('excludePaths')
        .execute(),
    ).rejects.toThrow();
  },
});
