import { boolean, jsonb, pgTable, primaryKey, text } from 'drizzle-orm/pg-core';

export const entries = pgTable('portfolio_entries', {
  collection: text('collection').notNull(),
  id: text('id').notNull(),
  data: jsonb('data').$type<Record<string, unknown>>().notNull(),
  deleted: boolean('deleted').notNull().default(false),
}, (table) => [primaryKey({ columns: [table.collection, table.id] })]);
