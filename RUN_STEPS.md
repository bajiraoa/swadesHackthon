# Run Steps

Use these steps to run the project locally on Windows.

## 1. Open the project

```powershell
cd D:\hackthon\Swades-AI-Hackathon\swadesHackthon
```

## 2. Install packages

```powershell
npm.cmd install
python -m pip install -r apps/server/requirements.txt
```

## 3. Create env files

Create `apps/server/.env`

```env
DATABASE_URL=postgres://postgres:password@localhost:5432/my-better-t-app
CORS_ORIGIN=http://localhost:3001
PYTHON_BIN=python
TRANSCRIPTION_MODEL=base
```

Create `apps/web/.env.local`

```env
NEXT_PUBLIC_SERVER_URL=http://localhost:3000
```

## 4. Start database

```powershell
npm.cmd run db:start
npm.cmd run db:push
```

## 5. Check project

```powershell
npm.cmd run check-types
```

## 6. Run app

```powershell
npm.cmd run dev
```

## 7. Test links

Backend health:

```powershell
Invoke-WebRequest http://localhost:3000/api/health
```

Open main UI:

```powershell
start http://localhost:3001
```

Open recorder UI:

```powershell
start http://localhost:3001/recorder
```

## 8. If Bun is not recognized

Run backend in one terminal:

```powershell
cd D:\hackthon\Swades-AI-Hackathon\swadesHackthon\apps\server
& "C:\Users\user_name\AppData\Local\Microsoft\WinGet\Packages\Oven-sh.Bun_Microsoft.Winget.Source_8wekyb3d8bbwe\bun-windows-x64\bun.exe" run --hot src/index.js
```

Run frontend in another terminal:

```powershell
cd D:\hackthon\Swades-AI-Hackathon\swadesHackthon
npm.cmd run dev:web
```

## 9. How to test transcription

1. Open `http://localhost:3001`
2. Upload a small `wav`, `mp3`, `m4a`, `mp4`, or `webm`
3. Keep file size under `100 MB`
4. Click `Create Transcript`
5. Edit and export after processing

## 10. How to test recorder

1. Open `http://localhost:3001/recorder`
2. Click `Record`
3. Allow microphone access
4. Stop recording
5. Download WAV chunk
6. Upload that WAV file on the main page

## 11. Stop database

```powershell
npm.cmd run db:stop
```
