import express from 'express';
import { errorHandler, notFoundHandler } from './errors/errorHandler';
import { TicketRepository } from './repositories/ticketRepository';
import { healthRouter } from './routes/health';
import { createTicketRouter } from './routes/tickets';
import { ClassificationLog } from './services/classificationLog';
import { ImportService } from './services/importService';
import { TicketService } from './services/ticketService';

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  const ticketService = new TicketService(
    new TicketRepository(),
    new ClassificationLog(),
  );
  const importService = new ImportService(ticketService);

  app.use(express.json());
  app.use(healthRouter);
  app.use('/tickets', createTicketRouter(ticketService, importService));
  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
