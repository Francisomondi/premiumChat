
import app from "./app.js";
import { env } from "./config/env.js";
import { connectDatabase } from "./config/database.js";

import {
  startMpesaStkReconciliationWorker,
  stopMpesaStkReconciliationWorker,
} from "./workers/mpesaStkReconciliation.worker.js";

import {
  runMediaProcessingWorker,
  stopMediaProcessingWorker,
} from "./workers/mediaProcessing.worker.js";

async function startServer() {
  try {
    await connectDatabase();

    let mediaWorkerPromise = null;

    const server = app.listen(env.PORT, () => {
      console.log(
        `Premium Chat API running at http://localhost:${env.PORT}`,
      );

      startMpesaStkReconciliationWorker();

      mediaWorkerPromise = runMediaProcessingWorker().catch((error) => {
        console.error("Media processing worker stopped unexpectedly:", error);
      });
    });

    let shuttingDown = false;

    const shutdown = async (signal) => {
      if (shuttingDown) return;

      shuttingDown = true;
      console.log(`${signal} received. Shutting down...`);

      stopMpesaStkReconciliationWorker();
      stopMediaProcessingWorker();

      try {
        if (server.listening) {
          await new Promise((resolve, reject) => {
            server.close((error) => {
              if (error) reject(error);
              else resolve();
            });
          });
        }

        // Allow any currently processing video to finish or clean up.
        if (mediaWorkerPromise) {
          await mediaWorkerPromise;
        }

        const mongoose = await import("mongoose");
        await mongoose.default.disconnect();

        console.log("MongoDB disconnected successfully.");
      } catch (error) {
        console.error("Graceful shutdown failed:", error);
        process.exitCode = 1;
      }
    };

    process.on("SIGTERM", () => void shutdown("SIGTERM"));
    process.on("SIGINT", () => void shutdown("SIGINT"));
  } catch (error) {
    console.error("Failed to start Premium Chat API:", error);
    process.exit(1);
  }
}

startServer();
