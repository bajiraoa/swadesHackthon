from __future__ import annotations

import json
import sys
from pathlib import Path

from faster_whisper import WhisperModel


def main() -> int:
    if len(sys.argv) < 3:
        print(
            json.dumps(
                {
                    "error": "Usage: python transcribe.py <media_path> <model_name>",
                }
            )
        )
        return 1

    media_path = Path(sys.argv[1]).resolve()
    model_name = sys.argv[2]

    if not media_path.exists():
        print(json.dumps({"error": f"File not found: {media_path}"}))
        return 1

    model = WhisperModel(model_name, device="cpu", compute_type="int8")
    segments, info = model.transcribe(
        str(media_path),
        task="translate",
        vad_filter=True,
        beam_size=5,
    )

    normalized_segments: list[dict[str, float | int | str | None]] = []
    transcript_lines: list[str] = []

    for index, segment in enumerate(segments):
        text = segment.text.strip()
        if not text:
            continue

        transcript_lines.append(text)
        normalized_segments.append(
            {
                "end": segment.end,
                "id": index,
                "start": segment.start,
                "text": text,
            }
        )

    print(
        json.dumps(
            {
                "duration": info.duration,
                "language": info.language,
                "segments": normalized_segments,
                "text": " ".join(transcript_lines).strip(),
            }
        )
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
