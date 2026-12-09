import { config } from "./config";
import { db } from "./db/knex";
import { createApp } from "./app";

const { app, clickTracker } = createApp(db);
clickTracker.start();

const server = app.listen(config.port, () => {
  console.log(`server has started on port ${config.port}`);
});

// Flush buffered clicks before exiting so a normal restart loses no analytics.
async function shutdown(signal: string) {
  console.log(`${signal} received, shutting down`);
  server.close();
  await clickTracker.stop();
  await db.destroy();
  process.exit(0);
}
process.on("SIGTERM", () => void shutdown("SIGTERM"));
process.on("SIGINT", () => void shutdown("SIGINT"));
