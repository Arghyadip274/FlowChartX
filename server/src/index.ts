import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { config } from 'dotenv';
import express from 'express';
import { checkAccess, localOnly, requirePassword } from './access.ts';
import { groqLlm } from './llm.ts';
import { createRoutes } from './routes.ts';
import { createStore } from './store.ts';

const root = (p: string) => fileURLToPath(new URL(`../../${p}`, import.meta.url));
config({ path: root('.env'), quiet: true });

const host = process.env.HOST || '127.0.0.1';
const password = process.env.APP_PASSWORD;
checkAccess(host, password);

const app = express();
app.disable('x-powered-by');
// For the hosting platform's health check: open, and says nothing about the app.
app.get('/healthz', (_req, res) => { res.send('ok'); });
app.use(password ? requirePassword(password) : localOnly);
app.use(express.json({ limit: '1mb' }));
app.use('/api', createRoutes(createStore(process.env.DATA_DIR || root('data')), groqLlm()));
if (existsSync(root('web/dist'))) app.use(express.static(root('web/dist')));

const port = Number(process.env.PORT) || 3001;
app.listen(port, host, () => {
  console.log(`FlowChartX server on http://${host === '127.0.0.1' ? 'localhost' : host}:${port}`);
  if (!existsSync(root('tools/plantuml.jar'))) console.warn('tools/plantuml.jar is missing: run "npm run setup"');
});
