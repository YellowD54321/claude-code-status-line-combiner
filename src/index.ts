import { spawnSync } from 'child_process';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';

interface Config {
    buddyStatusSh: string;
    horizontal?: boolean;
}

function loadConfig(): Config {
    const configPath = path.join(os.homedir(), '.config', 'status-line-combiner', 'config.json');
    try {
        const content = fs.readFileSync(configPath, 'utf-8');
        return JSON.parse(content) as Config;
    } catch {
        return { buddyStatusSh: '', horizontal: true };
    }
}

// 計算字串的可見長度（忽略 ANSI escape codes）
function visibleLength(s: string): number {
    return s.replace(/\x1b\[[0-9;]*m/g, '').replace(/⠀/g, '').length;
}

// 將字串填充到指定寬度
function padToWidth(s: string, width: number): string {
    const visible = visibleLength(s);
    const padding = Math.max(0, width - visible);
    return s + ' '.repeat(padding);
}

// 移除 buddy 行的開頭空白和 Braille Blank
function stripLeadingPadding(s: string): string {
    return s.replace(/^[\s⠀]+/, '');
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
    const ccBin = path.resolve(import.meta.dir, '..', 'node_modules', '.bin', 'ccstatusline');
    const ccResult = spawnSync(ccBin, [], {
        input,
        encoding: 'utf-8',
        timeout: 5000,
        stdio: ['pipe', 'pipe', 'ignore'],
    });
    const ccOutput = (ccResult.stdout ?? '').trimEnd();

    // 2. Get buddy-status.sh output
    let buddyOutput = '';
    const buddySh = config.buddyStatusSh;
    if (buddySh && fs.existsSync(buddySh)) {
        const buddyResult = spawnSync(buddySh, [], {
            encoding: 'utf-8',
            timeout: 3000,
            stdio: ['ignore', 'pipe', 'ignore'],
        });
        buddyOutput = (buddyResult.stdout ?? '').trimEnd();
    }

    // 3. Decide layout: horizontal or vertical
    const termWidth = process.stdout.columns ?? 120;
    const ccWidth = 65;
    const gap = 2;
    const minBuddyWidth = 15;
    const requiredWidth = ccWidth + gap + minBuddyWidth;

    const useHorizontal = config.horizontal !== false && termWidth >= requiredWidth;

    if (!useHorizontal) {
        // Vertical stacking (fallback)
        const parts = [ccOutput, buddyOutput].filter(s => s.length > 0);
        process.stdout.write(parts.join('\n') + '\n');
    } else {
        // Horizontal merge
        const ccLines = ccOutput.split('\n');
        const buddyLines = buddyOutput.split('\n');
        const maxLines = Math.max(ccLines.length, buddyLines.length);

        for (let i = 0; i < maxLines; i++) {
            const ccLine = ccLines[i] ?? '';
            const buddyLine = buddyLines[i] ?? '';

            if (ccLine.length > 0) {
                // Paired lines: strip buddy padding for compact display
                const buddyStripped = stripLeadingPadding(buddyLine);
                const paddedCc = padToWidth(ccLine, ccWidth);
                process.stdout.write(paddedCc + ' '.repeat(gap) + buddyStripped + '\n');
            } else if (buddyLine.length > 0) {
                // Buddy-only lines: align with buddy position in paired lines
                const buddyStripped = stripLeadingPadding(buddyLine);
                const alignment = ' '.repeat(ccWidth + gap);
                process.stdout.write(alignment + buddyStripped + '\n');
            }
        }
    }
}

main().catch(err => {
    console.error('Error:', err);
    process.exit(1);
});
