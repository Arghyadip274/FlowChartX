# FlowChartX

Describe a system in plain text and get all 14 UML diagram types for it, with navigation between them.

## Requirements
Node 22+, Java 17+, and a Groq API key from https://console.groq.com/keys.

## Setup
    npm install
    npm run setup     # downloads PlantUML, creates .env
Put your key in `.env` as `GROQ_API_KEY`.

## Run
    npm run dev       # http://localhost:5173
Or `npm run build && npm start`, then open http://localhost:3001.

## Other commands
    npm run demo      # offline sample project, no API key needed
    npm test
    npm run typecheck

## Notes
- Diagrams render on your machine. Your description and system model are sent to Groq's API.
- Each diagram is generated when first opened, to stay within rate limits. The app waits and retries when Groq's per-minute limit is hit, so Generate all takes several minutes on the free tier. Set GROQ_TPM in `.env` if your limit differs from 8000.
- Composite Structure, Profile, Communication and Interaction Overview are approximated, as PlantUML has no native form for them.
- Layout is automatic; there is no drag-and-drop canvas.
- Projects are stored as JSON files in `data/`.

## Hosting
The app runs as one Docker container. `render.yaml` sets it up on Render: choose New > Blueprint, pick this repo, and enter:
- `GROQ_API_KEY`: your Groq key
- `APP_PASSWORD`: a shared password of at least 12 characters

The browser asks for the password; any user name works. The server will not start on a network without one.

On Render's free plan the app sleeps when idle, and saved projects are lost whenever it sleeps or restarts. To keep them, use a paid plan, attach a disk and set `DATA_DIR` to its mount path.
