import { sql } from "drizzle-orm";
import { integer, jsonb, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";

export type TranscriptSegmentRecord = {
  end: number | null;
  id: number;
  start: number | null;
  text: string;
};

export const transcripts = pgTable("transcripts", {
  id: uuid("id").defaultRandom().primaryKey(),
  fileName: text("file_name").notNull(),
  mediaType: text("media_type").notNull(),
  fileSizeBytes: integer("file_size_bytes").notNull(),
  durationSeconds: integer("duration_seconds"),
  language: text("language").notNull().default("unknown"),
  transcriptText: text("transcript_text").notNull(),
  segments: jsonb("segments")
    .$type<TranscriptSegmentRecord[]>()
    .notNull()
    .default(sql`'[]'::jsonb`),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export type TranscriptRecord = typeof transcripts.$inferSelect;
export type NewTranscriptRecord = typeof transcripts.$inferInsert;
