import * as fs from "node:fs";
import * as path from "node:path";

import {
  DECAY_PID_KEY,
  LOGS_DIR,
  getState,
  isProcessRunning,
  sleep,
} from "./util.mjs";

const pidState = getState(DECAY_PID_KEY);

if (pidState === undefined) {
  console.error(`${DECAY_PID_KEY} state could not be found. Exiting...`);
  process.exit(1);
}

const pid = Number.parseInt(pidState, 10);

if (Number.isNaN(pid)) {
  console.error(`Invalid PID stored in ${DECAY_PID_KEY}: ${pidState}`);
  process.exit(1);
}

console.log(`Stopping Turbo Cache Server (PID: ${pid})`);

if (!isProcessRunning(pid)) {
  console.log(`Process ${pid} is not running. It may have already exited.`);
} else {
  try {
    process.kill(pid, "SIGTERM");

    const maxAttempts = 20;
    const delayMs = 500;

    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      if (!isProcessRunning(pid)) {
        console.log("Turbo Cache Server stopped successfully.");
        break;
      }

      console.log(`Waiting ${delayMs}ms for server to shut down...`);
      await sleep(delayMs);
    }

    if (isProcessRunning(pid)) {
      console.warn(
        "Graceful shutdown timed out. Sending SIGKILL to terminate the process."
      );

      process.kill(pid, "SIGKILL");
    }
  } catch (error) {
    if (!(error instanceof Error)) {
      throw error;
    }

    const nodeError = error as NodeJS.ErrnoException;

    switch (nodeError.code) {
      case "ESRCH":
        console.log(`Process ${pid} no longer exists.`);
        break;

      case "EPERM":
        console.error(`Permission denied while attempting to stop PID ${pid}.`);
        break;

      default:
        console.error(`Failed to stop process ${pid}.`, nodeError);
        throw error;
    }
  }
}

// -----------------------------------------------------------------------------
// Print server logs for debugging.
// -----------------------------------------------------------------------------

const logsDir = process.env.INPUT_LOGS_DIRECTORY ?? LOGS_DIR;
const logFile = path.resolve(logsDir, "decay.log");

console.log(`Reading Turbo Cache Server logs from ${logFile}`);

if (fs.existsSync(logFile)) {
  const serverLogs = fs.readFileSync(logFile, "utf8");
  console.log(serverLogs);
} else {
  console.warn(`Log file not found: ${logFile}`);
}

process.exit(0);
