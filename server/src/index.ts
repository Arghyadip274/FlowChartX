import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { config } from 'dotenv';
import express from 'express';
import { groqLlm } from './llm.ts';
import { createRoutes } from './routes.ts';
import { createStore } from './store.ts';

const root = (p: string) => fileURLToPath(new URL(`../../${p}`, import.meta.url));
config({ path: root('.env'), quiet: true });

const app = express();
// Local-only app with no login: refuse other host names (DNS rebinding).
app.use((req, res, next) => {
  if (['localhost', '127.0.0.1'].includes(req.hostname)) next();
  else res.status(403).end();
});
app.use(express.json({ limit: '1mb' }));
app.use('/api', createRoutes(createStore(root('data')), groqLlm()));
if (existsSync(root('web/dist'))) app.use(express.static(root('web/dist')));

const port = Number(process.env.PORT) || 3001;
app.listen(port, '127.0.0.1', () => {
  console.log(`FlowChartX server on http://localhost:${port}`);
  if (!existsSync(root('tools/plantuml.jar'))) console.warn('tools/plantuml.jar is missing: run "npm run setup"');
});
