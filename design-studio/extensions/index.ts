/**
 * design-studio — pi extension
 *
 * Port of the Claude Code SessionStart hook (`scripts/detect-design-context.sh`).
 * Runs the detector once per session and injects its output as context on the
 * first agent turn, mirroring Claude's SessionStart behavior.
 *
 * API ref: https://github.com/earendil-works/pi/blob/main/packages/coding-agent/docs/extensions.md
 */
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { execFileSync } from "node:child_process";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { existsSync } from "node:fs";

const HERE = dirname(fileURLToPath(import.meta.url));
const SCRIPT = join(HERE, "..", "scripts", "detect-design-context.sh");

function runDetector(): string {
  if (!existsSync(SCRIPT)) return "";
  try {
    return execFileSync("bash", [SCRIPT], { encoding: "utf8", timeout: 10_000 }).trim();
  } catch (e: any) {
    return (e?.stdout || "").toString().trim();
  }
}

export default function (pi: ExtensionAPI) {
  let context = "";
  let injected = false;

  pi.on("session_start", async () => {
    context = runDetector();
  });

  // Inject the detected design context once, on the first agent turn.
  pi.on("before_agent_start", async (event: any) => {
    if (injected || !context) return;
    injected = true;
    return {
      message: {
        customType: "design-studio-context",
        content: `# Design Studio — project context\n\n${context}`,
        display: true,
      },
    };
  });
}
