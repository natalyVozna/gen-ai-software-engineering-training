import express from 'express';
import { errorHandler, notFoundHandler } from './errors/errorHandler';
import { TicketRepository } from './repositories/ticketRepository';
import { healthRouter } from './routes/health';
import { createTicketRouter } from './routes/tickets';
import { TicketService } from './services/ticketService';

export function createApp() {
  const app = express();
  const ticketService = new TicketService(new TicketRepository());

  app.use(express.json());
  app.use(healthRouter);
  app.use('/tickets', createTicketRouter(ticketService));
  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
