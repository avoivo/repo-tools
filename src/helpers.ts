// import { Metadata } from "chromadb";
import { type FileInfo } from "./types.js";
import { Dirent } from "fs";
import * as fs from "fs/promises";
import path from "path";
import { CODE_EXTENSIONS, IGNORED_DIRS } from "./consts.js";

function isPathWithinRoot(root: string, targetPath: string): boolean {
    const resolvedRoot = path.resolve(root);
    const resolvedTarget = path.resolve(targetPath);
    return resolvedTarget.startsWith(resolvedRoot + path.sep);
}

// Helper function to traverse repository
export async function traverseRepository(dir: string, repoPath: string, files: FileInfo[]): Promise<void> {
    console.log(`Traversing directory: ${dir}`);
    const entries: Dirent[] = await fs.readdir(dir, { withFileTypes: true });

    for (const entry of entries) {
        const fullPath: string = path.join(dir, entry.name);

        // NEW: Sandbox check - skip if path escapes root
        if (!isPathWithinRoot(repoPath, fullPath)) {
            console.warn(`Skipping path outside root: ${fullPath}`);
            continue;  // Or throw new Error(`Path ${fullPath} is outside allowed root`);
        }

        if (entry.isDirectory()) {
            if (IGNORED_DIRS.includes(entry.name)) {
                console.log(`Skipping ignored directory: ${entry.name}`);
                continue;
            }
            await traverseRepository(fullPath, repoPath, files);
        } else if (entry.isFile()) {
            const ext: string = path.extname(entry.name);
            if (CODE_EXTENSIONS.includes(ext)) {
                try {
                    console.log(`Reading file: ${fullPath}`);
                    const content: string = await fs.readFile(fullPath, "utf-8");
                    files.push({
                        path: fullPath,
                        content,
                        relativePath: path.relative(repoPath, fullPath)
                    });
                } catch (e) {
                    console.error(`Error reading ${fullPath}:`, e);
                }
            }
        }
    }
}