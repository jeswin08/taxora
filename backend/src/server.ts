import "dotenv/config";
import app from "./app.js";
import { connectDatabase, disconnectDatabase } from "./config/database.js";
import { assertServerConfig, getConfig } from "./config/env.js";
import { createConfiguredSuperAdmin } from "./services/auth.js";

const config = getConfig();
assertServerConfig(config);

await connectDatabase(config.mongodbUri);
await createConfiguredSuperAdmin(config.superAdminEmail, config.superAdminPassword);

const server = app.listen(config.port, () => {
  console.info(`Taxora API listening on http://localhost:${config.port}`);
});

let shuttingDown = false;
async function shutdown(signal: string) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.info(`${signal} received; closing the API server`);
  server.close(async error => {
    if (error) {
      console.error("Could not close the API server cleanly:", error);
      process.exitCode = 1;
    }
    try {
      await disconnectDatabase();
    } catch (disconnectError) {
      console.error("Could not disconnect from MongoDB cleanly:", disconnectError);
      process.exitCode = 1;
    }
  });
}

process.on("SIGINT", () => void shutdown("SIGINT"));
process.on("SIGTERM", () => void shutdown("SIGTERM"));
