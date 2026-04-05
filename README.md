# Swades Transcript

Local transcription app built with:

- Next.js UI
- Hono backend
- PostgreSQL + Drizzle
- Python `faster-whisper` for free local transcription

This project lets you:

- upload audio or video files
- transcribe speech into English locally
- store transcripts in PostgreSQL
- edit transcript text and timestamped segments
- export transcripts as `txt`, `json`, or `srt`
- record audio in the browser from the recorder page

## Requirements

Install these before running the app:

1. Node.js
2. Python 3
3. Bun
4. Docker Desktop

## Project URLs

When the app is running:

- Web UI: `http://localhost:3001`
- Recorder UI: `http://localhost:3001/recorder`
- API server: `http://localhost:3000`
- Health check: `http://localhost:3000/api/health`

## First-Time Setup

Open a terminal in the repo root:

```bash
cd D:\hackthon\Swades-AI-Hackathon\swadesHackthon
```

### 1. Install Node packages

```bash
npm install
```

If PowerShell blocks `npm`, use:

```bash
npm.cmd install
```

### 2. Install Python packages

```bash
python -m pip install -r apps/server/requirements.txt
```

### 3. Create environment files

Create `apps/server/.env`:

```env
DATABASE_URL=postgres://postgres:password@localhost:5432/my-better-t-app
CORS_ORIGIN=http://localhost:3001
PYTHON_BIN=python
TRANSCRIPTION_MODEL=base
```

Create `apps/web/.env.local`:

```env
NEXT_PUBLIC_SERVER_URL=http://localhost:3000
```

### 4. Start PostgreSQL with Docker

```bash
npm.cmd run db:start
```

This uses the included Docker setup and starts PostgreSQL on port `5432`.

### 5. Push the database schema

```bash
npm.cmd run db:push
```

### 6. Start the app

In a fresh terminal at the repo root:

```bash
npm.cmd run dev
```

## Bun Fallback

If `bun` is not recognized in your terminal even after installing it, use this backend command in a separate terminal:

```powershell
cd D:\hackthon\Swades-AI-Hackathon\swadesHackthon\apps\server
& "C:\Users\bajir\AppData\Local\Microsoft\WinGet\Packages\Oven-sh.Bun_Microsoft.Winget.Source_8wekyb3d8bbwe\bun-windows-x64\bun.exe" run --hot src/index.js
```

Then run the frontend in another terminal:

```powershell
cd D:\hackthon\Swades-AI-Hackathon\swadesHackthon
npm.cmd run dev:web
```

## Verified Commands

These commands were checked against the current repo:

```bash
npm.cmd run check-types
npm.cmd run db:start
npm.cmd run db:push
npm.cmd run dev
```

## How To Test

### Basic startup test

1. Open `http://localhost:3000/api/health`
2. You should see JSON like:

```json
{"service":"transcription-api","status":"ok"}
```

3. Open `http://localhost:3001`
4. You should see the transcript UI

### Upload test

Use one of these:

- a small `mp3`
- a small `wav`
- a short `m4a`
- a short `mp4`
- a short `webm`

Recommended first test:

- 10 to 60 seconds
- clear speech
- file smaller than `100 MB`

### Recorder test

The app also includes a browser recorder page:

- open `http://localhost:3001/recorder`
- click `Record`
- allow microphone permission
- speak for a few seconds
- stop recording
- download a recorded WAV chunk
- upload that WAV file on the main page at `http://localhost:3001`

### Expected flow

1. Open the home page
2. Choose an audio or video file
3. Click `Create Transcript`
4. Wait for processing
5. Transcript appears in `Saved transcripts`
6. Open it in the editor
7. Save edits
8. Export as `TXT`, `JSON`, or `SRT`

## Current Limits

This is a local demo, so keep testing practical:

- max upload size: `100 MB`
- shorter files work best
- 1-hour media files are not recommended in the current version

If you upload a file larger than `100 MB`, the app will reject it with a clear message.

## Useful Commands

Run everything:

```bash
npm.cmd run dev
```

Start only database:

```bash
npm.cmd run db:start
```

Push schema again:

```bash
npm.cmd run db:push
```

Run only frontend:

```bash
npm.cmd run dev:web
```

Run only backend:

```bash
npm.cmd run dev:server
```

Type-check:

```bash
npm.cmd run check-types
```

Stop database:

```bash
npm.cmd run db:stop
```

Remove database container:

```bash
npm.cmd run db:down
```

## API Routes

- `GET /api/health`
- `GET /api/transcripts`
- `GET /api/transcripts/:id`
- `POST /api/transcriptions`
- `PUT /api/transcripts/:id`
- `GET /api/transcripts/:id/export?format=txt|json|srt`

## Troubleshooting

### `bun is not recognized`

Open a new terminal and try again. If it still fails, use the Bun fallback command above.

### `Failed to fetch`

Usually one of these:

- backend is not running
- file is larger than `100 MB`
- unsupported file format

Check `http://localhost:3000/api/health` first.

### Docker permission error

Run Docker Desktop first, then rerun:

```bash
npm.cmd run db:start
```

### PowerShell blocks `npm`

Use `npm.cmd` instead of `npm`.

## Notes

- The active app entry files are:
  - `apps/web/src/app/page.jsx`
  - `apps/server/src/index.js`
- The recorder route is available at `apps/web/src/app/recorder/page.tsx`
- The backend still relies on shared workspace packages that use TypeScript internally, which is normal for this monorepo.
