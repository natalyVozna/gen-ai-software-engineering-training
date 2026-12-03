import { createApp } from './app';

const port = Number(process.env.PORT ?? 3000);
const host = process.env.HOST ?? '127.0.0.1';

createApp().listen(port, host, (error?: Error) => {
  if (error) {
    throw error;
  }
  console.log(`Ticket API listening on http://${host}:${port}`);
});
