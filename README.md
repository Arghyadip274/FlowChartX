# FlowChartX

Describe a system in plain text and get UML diagrams of its architecture. FlowChartX covers all 14 UML diagram types and lets you jump between them by clicking on any part of the system.

![A component diagram in FlowChartX, with a panel listing the other diagrams that show the Order Service](docs/screenshot.jpg)

## Watch the video

[![Launch video poster: one sentence, fourteen drawings, every type of UML diagram](brag-output/brag.jpg)](brag-output/brag.mp4)

Click the picture for the 21-second video (with sound). The system in it is a sample, waiting time is cut, and the line-by-line drawing is an effect made for the video.

## What it does

- **Draws from a description.** "A food delivery app with couriers and live tracking" becomes a model of people, services, data and flows, then diagrams.
- **Keeps diagrams consistent.** Every diagram is a view of the same model, so names match from one to the next.
- **Links diagrams together.** Click a name to see which other diagrams it appears in, and open them from there.
- **Changes in plain language.** Type "add a payment gateway" and the model is updated. Diagrams affected by the change are marked out of date.
- **Lets you edit the source.** Change a diagram's PlantUML with a live preview.
- **Exports** SVG, PNG and PlantUML source.

### Diagram types

| Structure | Behavior | Interaction |
|---|---|---|
| Class | Use Case | Sequence |
| Object | Activity (flowchart) | Communication* |
| Component | State Machine | Timing |
| Deployment | | Interaction Overview* |
| Package | | |
| Composite Structure* | | |
| Profile* | | |

\* PlantUML has no native form for these, so they are approximated with other shapes.

## Get started

You need:

- [Node.js](https://nodejs.org) 22.12 or newer (even-numbered releases)
- Java 17 or newer, which runs PlantUML
- Graphviz on macOS or Linux (the Windows version of PlantUML includes it)
- A [Groq API key](https://console.groq.com/keys)

```bash
git clone https://github.com/Arghyadip274/FlowChartX.git
cd FlowChartX
npm install
npm run setup    # downloads PlantUML and creates .env
```

Open `.env` and set `GROQ_API_KEY`. Then start the app:

```bash
npm run dev
```

Open http://localhost:5173.

**No API key yet?** Run `npm run demo` to add a sample project with all 14 diagrams, then open it from the start page.

## How it works

```mermaid
flowchart LR
    A[Your description] --> B[Groq: build the system model]
    B --> C[(System model)]
    C --> D[Groq: write PlantUML for one diagram]
    D --> E[PlantUML: draw it]
    E -->|error, up to 2 retries| D
    E --> F[Diagram in the browser]
    G[Change request] --> H[Groq: update the model]
    H --> C
```

1. The description becomes a **system model**: elements, relationships, flows and states, checked against a schema.
2. When you first open a diagram, only the parts of the model it needs are sent to the AI, which replies with PlantUML.
3. The server draws it with PlantUML. If the source is invalid, the error goes back to the AI for a corrected version.
4. The result is saved, so opening the diagram again uses no AI requests.

### Project layout

| Folder | Contents |
|---|---|
| `web/` | React and Vite front end |
| `server/` | Express API, Groq client, PlantUML rendering, storage |
| `shared/` | Model schema, diagram type list, and logic used by both sides |
| `scripts/` | Setup and demo project |
| `data/` | Saved projects, one JSON file each (not in git) |

To adjust what a diagram type shows or how the AI is told to draw it, edit `shared/src/diagrams.ts`.

### API

All routes start with `/api`.

| Route | Purpose |
|---|---|
| `GET /health` | Whether a Groq key is set, and the model in use |
| `GET /projects` | List projects |
| `POST /projects` | Create a project from a description |
| `GET /projects/:id` | Get a project with its diagrams |
| `POST /projects/:id/instruct` | Change the system in plain language |
| `POST /projects/:id/diagrams/:type/generate` | Draw a diagram |
| `PUT /projects/:id/diagrams/:type` | Save edited PlantUML |
| `GET /projects/:id/diagrams/:type/png` | Download a PNG |
| `POST /render` | Preview PlantUML without saving |

## Settings

Set these in `.env`, or as environment variables on a host.

| Name | Default | Purpose |
|---|---|---|
| `GROQ_API_KEY` | none | Required for AI features |
| `GROQ_MODEL` | `openai/gpt-oss-120b` | Must support strict JSON schema output |
| `GROQ_TPM` | `8000` | Your Groq plan's tokens-per-minute limit |
| `PORT` | `3001` | Server port |
| `HOST` | `127.0.0.1` | Set to `0.0.0.0` to accept outside connections; needs `APP_PASSWORD` |
| `APP_PASSWORD` | none | Shared password, at least 12 characters |
| `DATA_DIR` | `data/` | Where projects are saved |
| `RENDER_CONCURRENCY` | `2` | Diagrams drawn at the same time |
| `RENDER_MAX_HEAP` | Java's default | Memory limit per drawing, such as `256m` |
| `RENDER_TIMEOUT_MS` | `30000` | Time allowed per drawing |

## Host it

The app runs as a single Docker container behind one shared password. The browser asks for it, and any user name works.

### Render

1. In [Render](https://render.com), choose **New > Blueprint** and pick this repo. The setup comes from `render.yaml`.
2. Enter `GROQ_API_KEY` and an `APP_PASSWORD` of at least 12 characters.
3. Deploy, then open the address Render gives you.

On the free plan the app sleeps when idle, and **saved projects are lost each time it sleeps, restarts or redeploys**. To keep them, use a paid plan, attach a disk and set `DATA_DIR` to its mount path.

### Any Docker host

```bash
docker build -t flowchartx .
docker run -p 10000:10000 \
  -e GROQ_API_KEY=your-key \
  -e APP_PASSWORD=a-long-password \
  -v flowchartx-data:/app/data \
  flowchartx
```

Put it behind HTTPS, because the password is sent with every request.

## Development

| Command | Purpose |
|---|---|
| `npm run dev` | Run the server and front end, reloading on changes |
| `npm run build` | Build the front end |
| `npm start` | Serve the built app at http://localhost:3001 |
| `npm test` | Run the tests (needs Java) |
| `npm run typecheck` | Check types |
| `npm run demo` | Create the sample project, or reset it |

## Privacy and security

- Descriptions, change requests and system models are sent to Groq. Drawing happens on your own server.
- PlantUML runs in its sandbox mode, so diagram source cannot read files or reach the network.
- Everyone with the password shares the same projects and the same Groq allowance.
- `.env` and `data/` are excluded from git.

## Limits

- **AI output varies.** Check diagrams before relying on them. If one is wrong, redraw it, edit its source or describe the change.
- **Groq's free tier is small.** The app waits when it reaches the per-minute limit, so drawing all 14 diagrams can take several minutes.
- **Layout is automatic.** Nodes cannot be dragged yet.

## Built with

[React](https://react.dev), [Vite](https://vite.dev), [Express](https://expressjs.com), [Zod](https://zod.dev), [CodeMirror](https://codemirror.net), [PlantUML](https://plantuml.com) and [Groq](https://groq.com).
