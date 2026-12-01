import { createApp } from './app';

const port = Number(process.env.PORT ?? 3000);

createApp().listen(port, (error?: Error) => {
  if (error) {
    throw error;
  }
  console.log(`Ticket API listening on http://localhost:${port}`);
});
