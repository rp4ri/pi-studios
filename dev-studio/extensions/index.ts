/**
 * dev-studio — pi extension
 *
 * Ports the Claude Code hooks for dev-studio:
 *   SessionStart -> detect-dev-context.sh + guardian-session-start.sh  (context injection)
 *   PreToolUse(Bash)  -> guardian-pre-bash.sh                          (destructive-command block)
 *   PreToolUse(Edit/Write) -> read-before-edit guard                   (reimplemented natively)
 *
 * NOTE on the read-before-edit guard: the original guardian-pre-edit.sh /
 * guardian-pre-write.sh rely on Claude's `transcript_path` to detect prior Read
 * calls. pi has no Claude transcript, so that logic is reimplemented here by
 * tracking the `read` tool natively within the session. The .sh files are kept
 * in scripts/ for reference but are NOT invoked for edit/write.
 *
 * API ref: https://github.com/earendil-works/pi/blob/main/packages/coding-agent/docs/extensions.md
 */
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { execFileSync } from "node:child_process";
import { join, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { existsSync } from "node:fs";

const HERE = dirname(fileURLToPath(import.meta.url));
const SCRIPTS = join(HERE, "..", "scripts");

function runScript(name: string, stdin?: string): string {
  const p = join(SCRIPTS, name);
  if (!existsSync(p)) return "";
  try {
    return execFileSync("bash", [p], {
      encoding: "utf8",
      timeout: 10_000,
      input: stdin ?? "",
    }).trim();
  } catch (e: any) {
    return (e?.stdout || "").toString().trim();
  }
}

export default function (pi: ExtensionAPI) {
  const readFiles = new Set<string>();
  let context = "";
  let injected = false;

  pi.on("session_start", async () => {
    const parts = [runScript("detect-dev-context.sh"), runScript("guardian-session-start.sh")]
      .filter(Boolean);
    context = parts.join("\n\n");
  });

  pi.on("before_agent_start", async () => {
    if (injected || !context) return;
    injected = true;
    return {
      message: {
        customType: "dev-studio-context",
        content: `# Dev Studio — project context\n\n${context}`,
        display: true,
      },
    };
  });

  pi.on("tool_call", async (event: any) => {
    const tool = (event.toolName || "").toLowerCase();
    const input = event.input || {};

    // Track reads to power the read-before-edit guard.
    if (tool === "read" && input.file_path) {
      readFiles.add(resolve(input.file_path));
      return;
    }

    // Read-before-edit: block edits/writes to files not read this session.
    if ((tool === "edit" || tool === "write") && input.file_path) {
      const fp = resolve(input.file_path);
      const isNewFile = tool === "write" && !existsSync(fp); // creating a brand-new file is fine
      if (!isNewFile && !readFiles.has(fp)) {
        return {
          block: true,
          reason: `Guardian: You must Read ${input.file_path} before editing it. This prevents blind edits that break existing functionality.`,
        };
      }
    }

    // Destructive-bash guard — delegate to the existing shell script via stdin.
    if (tool === "bash" && input.command) {
      const out = runScript("guardian-pre-bash.sh", JSON.stringify({ tool_input: { command: input.command } }));
      try {
        const parsed = JSON.parse(out);
        const decision = parsed?.hookSpecificOutput?.permissionDecision;
        if (decision === "deny") {
          return { block: true, reason: parsed.hookSpecificOutput.permissionDecisionReason || "Guardian: blocked destructive command." };
        }
      } catch {
        /* script printed nothing / non-JSON -> allow */
      }
    }
  });
}
