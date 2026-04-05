"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  CheckCircle2,
  Clipboard,
  Download,
  FileAudio2,
  FileText,
  FileVideo,
  LoaderCircle,
  Save,
  Upload,
} from "lucide-react";
import { toast } from "sonner";

import { env } from "@my-better-t-app/env/web";
import { Button } from "@my-better-t-app/ui/components/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@my-better-t-app/ui/components/card";

const MAX_UPLOAD_BYTES = 100 * 1024 * 1024;
const supportedFormats = new Set([
  "video/mp4",
  "video/webm",
  "audio/wav",
  "audio/wave",
  "audio/mpeg",
  "audio/mp3",
  "audio/m4a",
  "audio/mpga",
  "audio/webm",
  "audio/x-m4a",
  "audio/x-wav",
]);

const supportedExtensions = new Set([".m4a", ".mp3", ".mp4", ".mpga", ".mpeg", ".wav", ".webm"]);

const formatBytes = (bytes) => {
  if (bytes < 1024) {
    return `${bytes} B`;
  }

  const units = ["KB", "MB", "GB"];
  let value = bytes / 1024;
  let unitIndex = 0;

  while (value >= 1024 && unitIndex < units.length - 1) {
    value /= 1024;
    unitIndex += 1;
  }

  return `${value.toFixed(1)} ${units[unitIndex]}`;
};

const formatTimestamp = (seconds) => {
  if (seconds === null || seconds === undefined) {
    return "--:--";
  }

  const totalSeconds = Math.max(0, Math.floor(seconds));
  const minutes = Math.floor(totalSeconds / 60);
  const remainder = totalSeconds % 60;
  return `${String(minutes).padStart(2, "0")}:${String(remainder).padStart(2, "0")}`;
};

const formatDate = (value) =>
  new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    month: "short",
  }).format(new Date(value));

const readJsonSafe = async (response) => {
  const text = await response.text();

  if (!text) {
    return {};
  }

  try {
    return JSON.parse(text);
  } catch {
    return { message: text };
  }
};

const getMediaIcon = (mediaType) => (mediaType?.startsWith("video/") ? FileVideo : FileAudio2);

const getExtension = (fileName) => {
  const lastDotIndex = fileName.lastIndexOf(".");

  if (lastDotIndex < 0) {
    return "";
  }

  return fileName.slice(lastDotIndex).toLowerCase();
};

const isSupportedMediaFile = (file) => {
  const normalizedType = file.type.toLowerCase().trim();
  const normalizedExtension = getExtension(file.name).trim();

  if (supportedExtensions.has(normalizedExtension)) {
    return true;
  }

  if (supportedFormats.has(normalizedType)) {
    return true;
  }

  if (normalizedType.startsWith("audio/") || normalizedType.startsWith("video/")) {
    return true;
  }

  return false;
};

export default function Home() {
  const fileInputRef = useRef(null);
  const [selectedFile, setSelectedFile] = useState(null);
  const [apiHealth, setApiHealth] = useState(null);
  const [apiHealthError, setApiHealthError] = useState(null);
  const [transcripts, setTranscripts] = useState([]);
  const [activeTranscriptId, setActiveTranscriptId] = useState(null);
  const [draftText, setDraftText] = useState("");
  const [draftSegments, setDraftSegments] = useState([]);
  const [requestError, setRequestError] = useState(null);
  const [isUploading, setIsUploading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isLoadingLibrary, setIsLoadingLibrary] = useState(true);

  const activeTranscript = useMemo(() => {
    return transcripts.find((item) => item.id === activeTranscriptId) ?? null;
  }, [activeTranscriptId, transcripts]);

  const hasUnsavedChanges = useMemo(() => {
    if (!activeTranscript) {
      return false;
    }

    return (
      draftText !== activeTranscript.text ||
      JSON.stringify(draftSegments) !== JSON.stringify(activeTranscript.segments)
    );
  }, [activeTranscript, draftSegments, draftText]);

  useEffect(() => {
    let cancelled = false;

    const loadInitialState = async () => {
      try {
        const [healthResponse, transcriptResponse] = await Promise.all([
          fetch(`${env.NEXT_PUBLIC_SERVER_URL}/api/health`, { cache: "no-store" }),
          fetch(`${env.NEXT_PUBLIC_SERVER_URL}/api/transcripts`, { cache: "no-store" }),
        ]);

        if (cancelled) {
          return;
        }

        if (healthResponse.ok) {
          setApiHealth(await healthResponse.json());
          setApiHealthError(null);
        } else {
          setApiHealth(null);
          setApiHealthError("Server unavailable");
        }

        if (transcriptResponse.ok) {
          const payload = await transcriptResponse.json();
          const items = payload.items ?? [];
          const firstItem = items[0] ?? null;

          setTranscripts(items);
          setActiveTranscriptId(firstItem?.id ?? null);
          setDraftText(firstItem?.text ?? "");
          setDraftSegments(firstItem?.segments ?? []);
        }
      } catch {
        if (!cancelled) {
          setApiHealth(null);
          setApiHealthError("Server unavailable");
          setRequestError("Could not reach the local API.");
        }
      } finally {
        if (!cancelled) {
          setIsLoadingLibrary(false);
        }
      }
    };

    void loadInitialState();

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!activeTranscript) {
      setDraftText("");
      setDraftSegments([]);
      return;
    }

    setDraftText(activeTranscript.text);
    setDraftSegments(activeTranscript.segments);
  }, [activeTranscript]);

  const handleFileChange = (event) => {
    const file = event.target.files?.[0] ?? null;
    setSelectedFile(file);
    setRequestError(null);
  };

  const handleTranscribe = async () => {
    if (!selectedFile) {
      setRequestError("Choose a video or audio file first.");
      return;
    }

    if (!isSupportedMediaFile(selectedFile)) {
      setRequestError("Use mp4, webm, wav, mp3, m4a, mpeg, or mpga files.");
      return;
    }

    if (selectedFile.size > MAX_UPLOAD_BYTES) {
      setRequestError("This local demo supports files up to 100 MB. Try a shorter clip.");
      return;
    }

    setIsUploading(true);
    setRequestError(null);

    try {
      const body = new FormData();
      body.set("file", selectedFile, selectedFile.name);

      const response = await fetch(`${env.NEXT_PUBLIC_SERVER_URL}/api/transcriptions`, {
        body,
        method: "POST",
      });

      const payload = await readJsonSafe(response);

      if (!response.ok) {
        throw new Error(payload.message ?? "Transcription failed.");
      }

      const createdItem = payload.item;
      setTranscripts((current) => [createdItem, ...current.filter((item) => item.id !== createdItem.id)]);
      setActiveTranscriptId(createdItem.id);
      setSelectedFile(null);

      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }

      toast.success("Transcript created.");
    } catch (error) {
      const message = error instanceof Error ? error.message : "Transcription failed.";
      setRequestError(message);
      toast.error(message);
    } finally {
      setIsUploading(false);
    }
  };

  const handleSelectTranscript = async (id) => {
    if (id === activeTranscriptId) {
      return;
    }

    try {
      const response = await fetch(`${env.NEXT_PUBLIC_SERVER_URL}/api/transcripts/${id}`, {
        cache: "no-store",
      });
      const payload = await readJsonSafe(response);

      if (!response.ok) {
        throw new Error(payload.message ?? "Could not load transcript.");
      }

      setTranscripts((current) => current.map((item) => (item.id === id ? payload : item)));
      setActiveTranscriptId(id);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not load transcript.");
    }
  };

  const handleSegmentChange = (id, text) => {
    setDraftSegments((current) =>
      current.map((segment) => (segment.id === id ? { ...segment, text } : segment)),
    );
  };

  const handleSave = async () => {
    if (!activeTranscript) {
      return;
    }

    setIsSaving(true);

    try {
      const response = await fetch(`${env.NEXT_PUBLIC_SERVER_URL}/api/transcripts/${activeTranscript.id}`, {
        body: JSON.stringify({
          segments: draftSegments,
          text: draftText,
        }),
        headers: {
          "Content-Type": "application/json",
        },
        method: "PUT",
      });

      const payload = await readJsonSafe(response);

      if (!response.ok) {
        throw new Error(payload.message ?? "Could not save transcript.");
      }

      setTranscripts((current) =>
        current.map((item) => (item.id === payload.id ? payload : item)),
      );
      toast.success("Transcript saved.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not save transcript.");
    } finally {
      setIsSaving(false);
    }
  };

  const handleCopy = async () => {
    if (!draftText) {
      return;
    }

    try {
      await navigator.clipboard.writeText(draftText);
      toast.success("Transcript copied.");
    } catch {
      toast.error("Clipboard access failed.");
    }
  };

  const handleExport = async (format) => {
    if (!activeTranscript) {
      return;
    }

    try {
      const response = await fetch(
        `${env.NEXT_PUBLIC_SERVER_URL}/api/transcripts/${activeTranscript.id}/export?format=${format}`,
      );
      const extension = format === "json" ? "json" : format === "srt" ? "srt" : "txt";

      if (!response.ok) {
        const payload = await readJsonSafe(response);
        throw new Error(payload.message ?? "Export failed.");
      }

      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `${activeTranscript.fileName.replace(/\.[^/.]+$/, "")}-transcript.${extension}`;
      anchor.click();
      URL.revokeObjectURL(url);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Export failed.");
    }
  };

  return (
    <main className="min-h-full bg-[linear-gradient(180deg,_rgba(12,18,24,0.98),_rgba(14,14,14,1))]">
      <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-8">
        <section className="space-y-3">
          <span className="inline-flex w-fit border border-border/70 bg-background/85 px-3 py-1 text-[11px] uppercase tracking-[0.24em] text-muted-foreground">
            Local Transcription App
          </span>
          <h1 className="max-w-3xl font-serif text-4xl leading-tight md:text-5xl">
            Upload media, transcribe it, edit the result, and export it.
          </h1>
          <p className="max-w-2xl text-sm leading-7 text-muted-foreground md:text-base">
            This Next.js and Hono app runs with a local transcription model. Keep uploads under
            100 MB for the best results in this demo.
          </p>
        </section>

        <section className="grid gap-6 lg:grid-cols-2">
          <Card className="border border-border/70 bg-background/90">
            <CardHeader>
              <CardTitle>Upload</CardTitle>
              <CardDescription>Choose one file and start a new transcript.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <button
                className="flex min-h-56 w-full flex-col items-center justify-center gap-4 border border-dashed border-border/70 bg-muted/10 px-6 py-8 text-center transition hover:bg-muted/20"
                onClick={() => fileInputRef.current?.click()}
                type="button"
              >
                <div className="flex size-14 items-center justify-center rounded-full border border-border/80 bg-background">
                  <Upload className="size-6" />
                </div>
                <div className="space-y-1">
                  <p className="text-sm font-medium">Choose a video or audio file</p>
                  <p className="text-xs text-muted-foreground">
                    Supported: mp4, webm, wav, mp3, m4a, mpeg, mpga. Max 100 MB.
                  </p>
                </div>
              </button>

              <input
                accept="audio/*,video/mp4,video/webm"
                className="hidden"
                onChange={handleFileChange}
                ref={fileInputRef}
                type="file"
              />

              <div className="flex flex-wrap items-center justify-between gap-3 border border-border/60 bg-muted/10 px-4 py-4">
                <div className="flex min-w-0 items-center gap-3">
                  <div className="flex size-10 items-center justify-center border border-border/70 bg-background">
                    {selectedFile?.type?.startsWith("video/") ? (
                      <FileVideo className="size-4" />
                    ) : (
                      <FileAudio2 className="size-4" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">
                      {selectedFile?.name ?? "No file selected"}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {selectedFile
                        ? `${selectedFile.type || "unknown type"} - ${formatBytes(selectedFile.size)}`
                        : "Select a local file to begin."}
                    </p>
                  </div>
                </div>

                <Button disabled={isUploading || !selectedFile} onClick={handleTranscribe}>
                  {isUploading ? (
                    <>
                      <LoaderCircle className="size-4 animate-spin" />
                      Processing
                    </>
                  ) : (
                    <>
                      <Upload className="size-4" />
                      Create Transcript
                    </>
                  )}
                </Button>
              </div>

              {requestError ? (
                <p className="border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
                  {requestError}
                </p>
              ) : null}

              <div className="flex items-center justify-between border border-border/60 bg-muted/10 px-4 py-3">
                <div>
                  <p className="text-sm font-medium">API status</p>
                  <p className="text-xs text-muted-foreground">{env.NEXT_PUBLIC_SERVER_URL}</p>
                </div>
                <div
                  className={`inline-flex items-center gap-2 border px-3 py-1 text-xs ${
                    apiHealth
                      ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                      : "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300"
                  }`}
                >
                  {apiHealth ? <CheckCircle2 className="size-3.5" /> : <LoaderCircle className="size-3.5" />}
                  {apiHealth?.status ?? apiHealthError ?? "Checking"}
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="border border-border/70 bg-background/90">
            <CardHeader>
              <CardTitle>Saved transcripts</CardTitle>
              <CardDescription>Open a stored transcript and continue editing it.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {isLoadingLibrary ? (
                <div className="flex min-h-56 items-center justify-center border border-dashed border-border/70 bg-muted/10">
                  <LoaderCircle className="size-5 animate-spin" />
                </div>
              ) : transcripts.length > 0 ? (
                transcripts.map((item) => {
                  const Icon = getMediaIcon(item.mediaType);

                  return (
                    <button
                      className={`w-full border px-3 py-3 text-left transition ${
                        item.id === activeTranscriptId
                          ? "border-sky-500/40 bg-sky-500/10"
                          : "border-border/60 bg-muted/10 hover:bg-muted/20"
                      }`}
                      key={item.id}
                      onClick={() => void handleSelectTranscript(item.id)}
                      type="button"
                    >
                      <div className="flex items-start gap-3">
                        <div className="mt-0.5 flex size-9 items-center justify-center border border-border/70 bg-background">
                          <Icon className="size-4" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium">{item.fileName}</p>
                          <p className="text-xs text-muted-foreground">
                            {formatTimestamp(item.durationSeconds)} - {formatBytes(item.fileSizeBytes)}
                          </p>
                          <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">
                            {item.text}
                          </p>
                        </div>
                      </div>
                      <div className="mt-3 text-[11px] uppercase tracking-[0.18em] text-muted-foreground">
                        {formatDate(item.updatedAt)}
                      </div>
                    </button>
                  );
                })
              ) : (
                <div className="flex min-h-56 flex-col items-center justify-center gap-3 border border-dashed border-border/70 bg-muted/10 px-6 text-center">
                  <FileText className="size-6 text-muted-foreground" />
                  <div className="space-y-1">
                    <p className="text-sm font-medium">No transcripts yet</p>
                    <p className="text-xs leading-6 text-muted-foreground">
                      Upload a smaller clip and your transcript will appear here.
                    </p>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </section>

        <Card className="border border-border/70 bg-background/90">
          <CardHeader>
            <CardTitle>Editor</CardTitle>
            <CardDescription>Edit transcript text, review timestamps, and export the file.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {activeTranscript ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-3 border border-border/60 bg-muted/10 px-4 py-3">
                  <div>
                    <p className="text-sm font-medium">{activeTranscript.fileName}</p>
                    <p className="text-xs text-muted-foreground">
                      {activeTranscript.language} - {formatTimestamp(activeTranscript.durationSeconds)}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button onClick={handleCopy} variant="outline">
                      <Clipboard className="size-4" />
                      Copy
                    </Button>
                    <Button onClick={() => void handleExport("txt")} variant="outline">
                      <Download className="size-4" />
                      TXT
                    </Button>
                    <Button onClick={() => void handleExport("srt")} variant="outline">
                      <Download className="size-4" />
                      SRT
                    </Button>
                    <Button onClick={() => void handleExport("json")} variant="outline">
                      <Download className="size-4" />
                      JSON
                    </Button>
                  </div>
                </div>

                <textarea
                  className="min-h-56 w-full border border-border/70 bg-background px-4 py-3 text-sm leading-7 outline-none transition focus:border-ring focus:ring-1 focus:ring-ring/50"
                  onChange={(event) => setDraftText(event.target.value)}
                  value={draftText}
                />

                <div className="flex items-center justify-between gap-3">
                  <p className="text-xs text-muted-foreground">
                    {hasUnsavedChanges ? "You have unsaved changes." : "All changes saved."}
                  </p>
                  <Button disabled={isSaving || !hasUnsavedChanges} onClick={handleSave}>
                    {isSaving ? (
                      <>
                        <LoaderCircle className="size-4 animate-spin" />
                        Saving
                      </>
                    ) : (
                      <>
                        <Save className="size-4" />
                        Save
                      </>
                    )}
                  </Button>
                </div>

                <div className="space-y-2">
                  <p className="text-xs font-medium uppercase tracking-[0.2em] text-muted-foreground">
                    Timestamps
                  </p>
                  <div className="max-h-[28rem] space-y-2 overflow-auto">
                    {draftSegments.length > 0 ? (
                      draftSegments.map((segment) => (
                        <div
                          className="grid grid-cols-[5rem_1fr] gap-3 border border-border/60 bg-background px-3 py-3"
                          key={segment.id}
                        >
                          <div className="pt-2 font-mono text-xs text-muted-foreground">
                            {formatTimestamp(segment.start)}
                          </div>
                          <textarea
                            className="min-h-20 w-full resize-y border border-border/60 bg-muted/10 px-3 py-2 text-sm outline-none transition focus:border-ring focus:ring-1 focus:ring-ring/50"
                            onChange={(event) => handleSegmentChange(segment.id, event.target.value)}
                            value={segment.text}
                          />
                        </div>
                      ))
                    ) : (
                      <div className="border border-dashed border-border/70 bg-muted/10 px-4 py-8 text-center text-xs text-muted-foreground">
                        No timestamped segments available for this transcript.
                      </div>
                    )}
                  </div>
                </div>
              </>
            ) : (
              <div className="flex min-h-72 flex-col items-center justify-center gap-3 border border-dashed border-border/70 bg-muted/10 px-6 text-center">
                <FileText className="size-6 text-muted-foreground" />
                <div className="space-y-1">
                  <p className="text-sm font-medium">No active transcript</p>
                  <p className="max-w-md text-xs leading-6 text-muted-foreground">
                    Upload a file on the left, then edit and export it here.
                  </p>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </main>
  );
}
