#!/usr/bin/env node
// Verifies repo AGENTS.md hygiene in CI:
//   1. Authored word count within budget (ignores auto-injected Next.js block).
//   2. Every AGENTS.md has a sibling CLAUDE.md -> AGENTS.md symlink.
//   3. No standalone GEMINI.md file (Antigravity/Gemini reads AGENTS.md natively).
//   4. Backticked repo-relative paths resolve on disk (skips globs/placeholders).
//
// Usage: node check-agents-docs.mjs [--root <dir>] [--root-budget <n>] [--nested-budget <n>]
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const SKIP_DIRS = new Set([
  ".git", "node_modules", ".next", "dist", "build", "DerivedData",
  "vendor", ".venv", ".context", "Pods", ".turbo", "coverage",
  ".build", ".worktrees", ".claude", ".agents", ".deepsec",
]);

const PATH_PREFIX = /^(?:docs|scripts|apps|packages|src|lib|tests|supabase|bin|ios|android|emails|inngest|infra|perf|design)\/[\w./-]+$/;
const TOP_FILES = new Set([
  "ecosystem.config.js", "ecosystem.config.cjs", "GLOSSARY.md",
  "CONTEXT.md", "DEPLOYMENT.md", "SUPABASE_GUIDE.md", "README.md",
]);

export function stripAutoBlocks(text) {
  return text.replace(/<!--\s*BEGIN:nextjs-agent-rules\s*-->[\s\S]*?<!--\s*END:nextjs-agent-rules\s*-->/g, "");
}

export function countAuthoredWords(text) {
  return stripAutoBlocks(text).split(/\s+/).filter(Boolean).length;
}

export function findFiles(root, targetName) {
  const out = [];
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.isDirectory()) {
        if (!SKIP_DIRS.has(entry.name)) walk(path.join(dir, entry.name));
      } else if (entry.name === targetName) {
        out.push(path.relative(root, path.join(dir, entry.name)));
      }
    }
  };
  walk(root);
  return out.sort();
}

export function extractRepoPaths(text) {
  const found = new Set();
  for (const m of stripAutoBlocks(text).matchAll(/`([^`\n]+)`/g)) {
    const raw = m[1].trim().replace(/#.*$/, "").replace(/:[0-9]+(?:-[0-9]+)?$/, "");
    if (!raw || /[*<>?{}|\s$]/.test(raw) || raw.includes("..") || raw.startsWith("/")) continue;
    if (PATH_PREFIX.test(raw) || TOP_FILES.has(raw)) found.add(raw);
  }
  return [...found];
}

export function checkRepoDocs(root, { rootBudget = 800, nestedBudget = 500, checkPaths = true } = {}) {
  const findings = [];
  const agentsFiles = findFiles(root, "AGENTS.md");
  if (!agentsFiles.includes("AGENTS.md")) {
    findings.push("missing root AGENTS.md");
  }

  for (const rel of agentsFiles) {
    const abs = path.join(root, rel);
    const dir = path.dirname(abs);
    const text = fs.readFileSync(abs, "utf8");
    const words = countAuthoredWords(text);
    const limit = rel === "AGENTS.md" ? rootBudget : nestedBudget;
    if (words > limit) {
      findings.push(`${rel}: ${words} authored words, budget ${limit} (${words - limit} over)`);
    }

    const claudePath = path.join(dir, "CLAUDE.md");
    if (!fs.existsSync(claudePath)) {
      findings.push(`${path.relative(root, claudePath)}: missing symlink to AGENTS.md`);
    } else {
      const stat = fs.lstatSync(claudePath);
      if (!stat.isSymbolicLink() || fs.readlinkSync(claudePath) !== "AGENTS.md") {
        findings.push(`${path.relative(root, claudePath)}: must symlink to AGENTS.md`);
      }
    }

    if (checkPaths) {
      for (const ref of extractRepoPaths(text)) {
        const fromRoot = path.join(root, ref);
        const fromDir = path.join(dir, ref);
        if (!fs.existsSync(fromRoot) && !fs.existsSync(fromDir)) {
          findings.push(`${rel}: referenced path not found on disk: ${ref}`);
        }
      }
    }
  }

  for (const geminiRel of findFiles(root, "GEMINI.md")) {
    findings.push(`${geminiRel}: remove standalone GEMINI.md (Antigravity/Gemini reads AGENTS.md natively)`);
  }

  return findings;
}

function main(argv) {
  let root = process.cwd();
  let rootBudget = 800;
  let nestedBudget = 500;
  let checkPaths = true;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--root") root = argv[++i];
    else if (argv[i] === "--root-budget") rootBudget = Number(argv[++i]);
    else if (argv[i] === "--nested-budget") nestedBudget = Number(argv[++i]);
    else if (argv[i] === "--no-path-check") checkPaths = false;
  }
  const findings = checkRepoDocs(path.resolve(root), { rootBudget, nestedBudget, checkPaths });
  for (const f of findings) console.error(`agents-docs: ${f}`);
  if (!findings.length) console.log("agents-docs: ok");
  return findings.length ? 1 : 0;
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url))) {
  process.exitCode = main(process.argv.slice(2));
}
