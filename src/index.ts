import { spawnSync } from "child_process";
import * as fs from "fs";
import * as os from "os";
import * as path from "path";

interface Config {
  buddyStatusSh: string;
  horizontal?: boolean;
}

function loadConfig(): Config {
  const configPath = path.join(
    os.homedir(),
    ".config",
    "status-line-combiner",
    "config.json"
  );
  try {
    const content = fs.readFileSync(configPath, "utf-8");
    return JSON.parse(content) as Config;
  } catch {
    return { buddyStatusSh: "", horizontal: true };
  }
}

// 計算字串的可見長度（只剝 ANSI escape codes；Braille Blank 在終端機是 1 column 寬，要算進去）
function visibleLength(s: string): number {
  return s.replace(/\x1b\[[0-9;]*m/g, "").length;
}

// 移除 buddy 行的開頭空白和 Braille Blank
function stripLeadingPadding(s: string): string {
  return s.replace(/^[\s⠀]+/, "");
}

// 計算 buddy 行開頭的可見 padding 寬度
function leadingPaddingWidth(s: string): number {
  const match = s.match(/^[\s⠀]+/);
  return match ? match[0].length : 0;
}

async function readStdin(): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const chunk of process.stdin) {
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString();
}

async function main() {
  const input = await readStdin();
  const config = loadConfig();

  // 1. Get ccstatusline output
  const ccBin = path.resolve(
    import.meta.dir,
    "..",
    "node_modules",
    ".bin",
    "ccstatusline"
  );
  const ccResult = spawnSync(ccBin, [], {
    input,
    encoding: "utf-8",
    timeout: 5000,
    stdio: ["pipe", "pipe", "ignore"],
  });
  const ccOutput = (ccResult.stdout ?? "").trimEnd();

  // 2. Get buddy-status.sh output
  let buddyOutput = "";
  const buddySh = config.buddyStatusSh;
  if (buddySh && fs.existsSync(buddySh)) {
    const buddyResult = spawnSync(buddySh, [], {
      encoding: "utf-8",
      timeout: 3000,
      stdio: ["ignore", "pipe", "ignore"],
    });
    buddyOutput = (buddyResult.stdout ?? "").trimEnd();
  }

  // 3. Decide layout: horizontal or vertical
  const buddyLines = buddyOutput.split("\n");
  const effectiveWidth = Math.max(0, ...buddyLines.map(visibleLength));
  const useHorizontal = config.horizontal !== false && effectiveWidth >= 60;

  if (!useHorizontal) {
    // Vertical stacking (fallback)
    const parts = [ccOutput, buddyOutput].filter((s) => s.length > 0);
    process.stdout.write(parts.join("\n") + "\n");
    return;
  }

  // Horizontal merge: ccstatusline 置左 + buddy 維持每行原本位置（保留 buddy-status.sh 設計）
  const ccLines = ccOutput.split("\n");
  const minGap = 2;
  const maxLines = Math.max(ccLines.length, buddyLines.length);

  for (let i = 0; i < maxLines; i++) {
    const ccLine = ccLines[i] ?? "";
    const buddyLine = buddyLines[i] ?? "";
    const buddyContent = stripLeadingPadding(buddyLine);
    const buddyOriginalPadding = leadingPaddingWidth(buddyLine);
    const ccVisible = visibleLength(ccLine);

    if (buddyContent.length === 0) {
      // 只有 ccstatusline:原樣輸出
      process.stdout.write(ccLine + "\n");
    } else if (ccLine.length === 0) {
      // 只有 buddy:原樣輸出
      process.stdout.write(buddyLine + "\n");
    } else {
      // 兩邊都有:cc 左 + 把 buddy 原本的 padding 當作分隔空白
      const spacing = Math.max(minGap, buddyOriginalPadding - ccVisible);
      process.stdout.write(ccLine + " ".repeat(spacing) + buddyContent + "\n");
    }
  }
}

main().catch((err) => {
  console.error("Error:", err);
  process.exit(1);
});
