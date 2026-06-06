import express from 'express';
import invoiceRoutes from './routes/invoice';
import webhookRoutes from './routes/webhook';

const app = express();

app.use(
  express.json({
    verify: (req: any, _res, buf) => {
      req.rawBody = buf;
    },
  }),
);

app.get('/health', (_req, res) => res.json({ status: 'ok' }));
app.use('/invoice', invoiceRoutes);
app.use('/webhook', webhookRoutes);

app.use((err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error(err);
  res.status(500).json({ error: 'Internal server error' });
});

export default app;
