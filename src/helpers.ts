import { type FileInfo, type ModelConfig } from "./types.js";
import { Dirent } from "fs";
import * as fs from "fs/promises";
import path from "path";
import chalk from 'chalk';
import { CODE_EXTENSIONS, EXCLUDED_EXTENSIONS, IGNORED_DIRS } from "./consts.js";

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
            if (EXCLUDED_EXTENSIONS.some(ignored => entry.name.endsWith(ignored))) {
                return;
            }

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

// Helper to get configuration
export function getConfig(): ModelConfig {
    const useVertexAI = process.env.USE_VERTEX_AI === 'true';

    if (useVertexAI) {
        if (!process.env.GCP_PROJECT_ID) {
            throw new Error('GCP_PROJECT_ID is required when using Vertex AI');
        }

        return {
            provider: 'vertexai',
            location: process.env.GCP_LOCATION || 'us-central1',
            model: process.env.VERTEX_MODEL || 'gemini-1.5-flash',
            embeddingModel: process.env.VERTEX_EMBEDDING_MODEL || 'text-embedding-004',
            temperature: parseFloat(process.env.TEMPERATURE || '0.7'),
            topP: parseFloat(process.env.TOP_P || '0.7'),
            credentials: process.env.GOOGLE_APPLICATION_CREDENTIALS,
        };
    } else {
        return {
            provider: 'ollama',
            model: process.env.OLLAMA_MODEL || 'qwen3:4b',
            embeddingModel: process.env.OLLAMA_EMBEDDING_MODEL || 'mxbai-embed-large',
            temperature: parseFloat(process.env.TEMPERATURE || '0.7'),
            topP: parseFloat(process.env.TOP_P || '0.7'),
        };
    }
}


// Helper to format agent response
export function formatAgentResponse(result: any): string {
    // Extract the actual content from the agent response
    if (result && result.messages && Array.isArray(result.messages)) {
        const lastMessage = result.messages[result.messages.length - 1];

        if (lastMessage && lastMessage.content) {
            return lastMessage.content;
        }
    }

    // Fallback to string conversion
    return typeof result === 'string' ? result : JSON.stringify(result, null, 2);
}

// Helper to display formatted output
export function displayOutput(title: string, content: string, type: 'success' | 'info' | 'warning' = 'info') {
    console.log('\n' + '='.repeat(80));

    switch (type) {
        case 'success':
            console.log(chalk.green.bold(`✓ ${title}`));
            break;
        case 'warning':
            console.log(chalk.yellow.bold(`⚠ ${title}`));
            break;
        default:
            console.log(chalk.blue.bold(`ℹ ${title}`));
    }

    console.log('='.repeat(80) + '\n');
    console.log(content);
    console.log('\n' + '='.repeat(80) + '\n');
}