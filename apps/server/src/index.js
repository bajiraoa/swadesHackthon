import { db } from "@my-better-t-app/db";
import { transcripts } from "@my-better-t-app/db/schema";
import { desc, eq } from "drizzle-orm";
import { env } from "@my-better-t-app/env/server";
import { Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import { cors } from "hono/cors";
import { logger } from "hono/logger";
import { z } from "zod";
import { unlink } from "node:fs/promises";
import { extname, join } from "node:path";
import { tmpdir } from "node:os";

const app = new Hono();
const port = Number(process.env.PORT ?? 3000);
const MAX_FILE_SIZE_BYTES = 100 * 1024 * 1024;

const supportedTypes = new Set([
  "audio/m4a",
  "audio/mp3",
  "audio/mpeg",
  "audio/mpga",
  "audio/wav",
  "audio/wave",
  "audio/webm",
  "audio/x-m4a",
  "audio/x-wav",
  "video/mp4",
  "video/webm",
]);

const supportedExtensions = new Set([
  ".m4a",
  ".mp3",
  ".mp4",
  ".mpga",
  ".mpeg",
  ".wav",
  ".webm",
]);

const isSupportedMediaFile = (file) => {
  const normalizedType = file.type.toLowerCase().trim();
  const normalizedExtension = extname(file.name).toLowerCase().trim();

  if (supportedExtensions.has(normalizedExtension)) {
    return true;
  }

  if (supportedTypes.has(normalizedType)) {
    return true;
  }

  if (normalizedType.startsWith("audio/") || normalizedType.startsWith("video/")) {
    return true;
  }

  return false;
};

const uploadSchema = z.object({
  file: z.instanceof(File),
});

const segmentSchema = z.object({
  end: z.number().nullable(),
  id: z.number().int(),
  start: z.number().nullable(),
  text: z.string(),
});

const updateTranscriptSchema = z.object({
  segments: z.array(segmentSchema),
  text: z.string(),
});

const localTranscriptionSchema = z.object({
  duration: z.number().nullable().optional(),
  language: z.string().optional(),
  segments: z
    .array(
      z.object({
        end: z.number().nullable().optional(),
        id: z.number().int().optional(),
        start: z.number().nullable().optional(),
        text: z.string().optional(),
      }),
    )
    .optional(),
  text: z.string().optional(),
});

const toApiRecord = (record) => ({
  createdAt: record.createdAt.toISOString(),
  durationSeconds: record.durationSeconds,
  fileName: record.fileName,
  fileSizeBytes: record.fileSizeBytes,
  id: record.id,
  language: record.language,
  mediaType: record.mediaType,
  segments: record.segments,
  text: record.transcriptText,
  updatedAt: record.updatedAt.toISOString(),
});

const escapeSrtValue = (value) => value.replaceAll("\r\n", "\n").trim();

const formatSrtTimestamp = (seconds) => {
  const safeSeconds = Math.max(0, seconds ?? 0);
  const totalMilliseconds = Math.floor(safeSeconds * 1000);
  const hours = Math.floor(totalMilliseconds / 3_600_000);
  const minutes = Math.floor((totalMilliseconds % 3_600_000) / 60_000);
  const remainingSeconds = Math.floor((totalMilliseconds % 60_000) / 1000);
  const milliseconds = totalMilliseconds % 1000;

  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:${String(
    remainingSeconds,
  ).padStart(2, "0")},${String(milliseconds).padStart(3, "0")}`;
};

const createSrt = (segments) =>
  segments
    .map((segment, index) => {
      return [
        String(index + 1),
        `${formatSrtTimestamp(segment.start)} --> ${formatSrtTimestamp(segment.end)}`,
        escapeSrtValue(segment.text),
      ].join("\n");
    })
    .join("\n\n");

const getTranscriptOrThrow = async (id) => {
  const [record] = await db.select().from(transcripts).where(eq(transcripts.id, id)).limit(1);

  if (!record) {
    throw new HTTPException(404, {
      message: "Transcript not found.",
    });
  }

  return record;
};

const transcribeLocally = async (file) => {
  const extension = extname(file.name).toLowerCase() || ".bin";
  const tempFilePath = join(tmpdir(), `${crypto.randomUUID()}${extension}`);

  try {
    await Bun.write(tempFilePath, file);

    const subprocess = Bun.spawn(
      [env.PYTHON_BIN, "apps/server/scripts/transcribe.py", tempFilePath, env.TRANSCRIPTION_MODEL],
      {
        cwd: process.cwd(),
        stderr: "pipe",
        stdout: "pipe",
      },
    );

    const [stdout, stderr, exitCode] = await Promise.all([
      new Response(subprocess.stdout).text(),
      new Response(subprocess.stderr).text(),
      subprocess.exited,
    ]);

    if (exitCode !== 0) {
      throw new HTTPException(502, {
        message: `Local transcription failed: ${(stderr || stdout).trim() || "unknown error"}`,
      });
    }

    const parsedPayload = localTranscriptionSchema.safeParse(JSON.parse(stdout));

    if (!parsedPayload.success) {
      throw new HTTPException(502, {
        message: "Local transcription returned an invalid response.",
      });
    }

    return parsedPayload.data;
  } finally {
    await unlink(tempFilePath).catch(() => undefined);
  }
};

app.use(logger());
app.use(
  "/*",
  cors({
    origin: env.CORS_ORIGIN,
    allowHeaders: ["Content-Type", "Authorization"],
    allowMethods: ["GET", "POST", "PUT", "OPTIONS"],
  }),
);

app.onError((error, c) => {
  if (error instanceof HTTPException) {
    return c.json({ message: error.message }, error.status);
  }

  console.error(error);
  return c.json({ message: "Internal server error" }, 500);
});

app.get("/", (c) => c.text("OK"));

app.get("/api/health", (c) =>
  c.json({
    service: "transcription-api",
    status: "ok",
    timestamp: new Date().toISOString(),
  }),
);

app.get("/api/transcripts", async (c) => {
  const records = await db.select().from(transcripts).orderBy(desc(transcripts.updatedAt));
  return c.json({ items: records.map(toApiRecord) });
});

app.get("/api/transcripts/:id", async (c) => {
  const record = await getTranscriptOrThrow(c.req.param("id"));
  return c.json(toApiRecord(record));
});

app.get("/api/transcripts/:id/export", async (c) => {
  const format = c.req.query("format") ?? "txt";
  const record = await getTranscriptOrThrow(c.req.param("id"));

  if (format === "json") {
    c.header("Content-Disposition", `attachment; filename="${record.fileName}-transcript.json"`);
    return c.json(toApiRecord(record));
  }

  if (format === "srt") {
    c.header("Content-Disposition", `attachment; filename="${record.fileName}-transcript.srt"`);
    c.header("Content-Type", "application/x-subrip; charset=utf-8");
    return c.body(createSrt(record.segments));
  }

  c.header("Content-Disposition", `attachment; filename="${record.fileName}-transcript.txt"`);
  c.header("Content-Type", "text/plain; charset=utf-8");
  return c.body(record.transcriptText);
});

app.put("/api/transcripts/:id", async (c) => {
  const payload = updateTranscriptSchema.safeParse(await c.req.json().catch(() => null));

  if (!payload.success) {
    throw new HTTPException(400, {
      message: "Provide `text` and `segments` to update the transcript.",
    });
  }

  const [updatedRecord] = await db
    .update(transcripts)
    .set({
      segments: payload.data.segments,
      transcriptText: payload.data.text,
      updatedAt: new Date(),
    })
    .where(eq(transcripts.id, c.req.param("id")))
    .returning();

  if (!updatedRecord) {
    throw new HTTPException(404, {
      message: "Transcript not found.",
    });
  }

  return c.json(toApiRecord(updatedRecord));
});

app.post("/api/transcriptions", async (c) => {
  const formData = await c.req.formData();
  const parsedPayload = uploadSchema.safeParse({ file: formData.get("file") });

  if (!parsedPayload.success) {
    throw new HTTPException(400, {
      message: "Attach one audio or video file in the `file` field.",
    });
  }

  const { file } = parsedPayload.data;

  if (file.size === 0) {
    throw new HTTPException(400, { message: "The uploaded file is empty." });
  }

  if (file.size > MAX_FILE_SIZE_BYTES) {
    throw new HTTPException(413, {
      message: "This local demo supports files up to 100 MB. Try a shorter clip.",
    });
  }

  if (!isSupportedMediaFile(file)) {
    throw new HTTPException(415, {
      message: "Use mp4, webm, wav, mp3, m4a, mpeg, or mpga media files.",
    });
  }

  const payload = await transcribeLocally(file);
  const transcriptText = payload.text?.trim();

  if (!transcriptText) {
    throw new HTTPException(502, {
      message: "No transcript text was produced for this file.",
    });
  }

  const normalizedSegments =
    payload.segments?.map((segment, index) => ({
      end: segment.end ?? null,
      id: segment.id ?? index,
      start: segment.start ?? null,
      text: segment.text?.trim() ?? "",
    })) ?? [];

  const [storedRecord] = await db
    .insert(transcripts)
    .values({
      durationSeconds: payload.duration ? Math.round(payload.duration) : null,
      fileName: file.name,
      fileSizeBytes: file.size,
      language: payload.language ?? "unknown",
      mediaType: file.type || "application/octet-stream",
      segments: normalizedSegments,
      transcriptText,
      updatedAt: new Date(),
    })
    .returning();

  if (!storedRecord) {
    throw new HTTPException(500, {
      message: "Transcript could not be stored.",
    });
  }

  return c.json({
    item: toApiRecord(storedRecord),
    message: "Transcript created and stored successfully.",
  });
});

console.log(`Server is running on http://localhost:${port}`);

export default {
  fetch: app.fetch,
  port,
};
