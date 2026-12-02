import { spawn } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";

const root = "/app";
const api = spawn(
  "python",
  ["-m", "uvicorn", "reachline_api.main:app", "--host", "127.0.0.1", "--port", "8000"],
  { cwd: root, env: { ...process.env, PYTHONPATH: "/app/apps/api" }, stdio: "inherit" },
);

let web;
let stopping = false;
function shutdown(code = 0) {
  if (stopping) return;
  stopping = true;
  for (const child of [api, web].filter(Boolean)) {
    if (child.exitCode === null && !child.killed) child.kill("SIGTERM");
  }
  const force = setTimeout(() => process.exit(code), 4000);
  force.unref();
}

api.on("error", (error) => {
  console.error("[Reachline] API process failed:", error);
  shutdown(1);
});
api.on("exit", (code, signal) => {
  if (!stopping) {
    console.error(`[Reachline] API exited (code=${code}, signal=${signal}). Stopping service.`);
    shutdown(code ?? 1);
  }
});

process.on("SIGTERM", () => shutdown(0));
process.on("SIGINT", () => shutdown(0));

// Do not start the public web process until the local API is accepting requests.
let apiReady = false;
for (let attempt = 0; attempt < 40 && !stopping; attempt += 1) {
  try {
    const response = await fetch("http://127.0.0.1:8000/api/v1/health");
    if (response.ok) { apiReady = true; break; }
  } catch { /* API is still starting. */ }
  await delay(500);
}
if (!apiReady) {
  console.error("[Reachline] API did not become healthy within 20 seconds.");
  shutdown(1);
} else if (!stopping) {
  web = spawn(
    process.execPath,
    ["node_modules/next/dist/bin/next", "start", "--hostname", "0.0.0.0", "--port", process.env.PORT || "10000"],
    { cwd: `${root}/apps/web`, env: process.env, stdio: "inherit" },
  );
  web.on("error", (error) => {
    console.error("[Reachline] web process failed:", error);
    shutdown(1);
  });
  web.on("exit", (code, signal) => {
    if (!stopping) {
      console.error(`[Reachline] web exited (code=${code}, signal=${signal}). Stopping service.`);
      shutdown(code ?? 1);
    }
  });
}
