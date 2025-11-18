#!/usr/bin/env node

import { Command } from 'commander';
import { createCodeAgent } from './agent.js';
import * as dotenv from 'dotenv';
import ora from 'ora';
import { displayOutput, formatAgentResponse, getConfig } from './helpers.js';
import chalk from 'chalk';
import { fileURLToPath } from 'url';
import { dirname, resolve } from 'path';
import { CONFIG_FILE } from './consts.js';
import { ToolsConfig } from './types.js';

// Get the directory where this script is located
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Load environment variables with proper priority:
// 1. System environment variables (highest priority - already set)
// 2. Current working directory .env (project-specific)
// 3. Script directory .env (tool defaults - lowest priority)

// Load from current working directory (doesn't override existing env vars)
dotenv.config({ path: resolve(process.cwd(), CONFIG_FILE), override: false });

// Load from script's directory (doesn't override existing env vars)
dotenv.config({ path: resolve(__dirname, CONFIG_FILE), override: false });

// CLI Program
const program = new Command();

program
    .name('repo-tools')
    .description('AI-powered code repository analysis and generation tool')
    .version('1.0.0');


// Index Command
program
    .command('index')
    .description('Index a code repository into ChromaDB')
    .argument('<path>', 'Path to the repository to index')
    .option('-c, --collection <name>', 'Collection name', 'code_repository')
    .option('-s, --chunk-size <number>', 'Chunk size for text splitting', '1000')
    .option('-o, --overlap <number>', 'Chunk overlap size', '200')
    .action(async (repoPath: string, options) => {
        const spinner = ora('Initializing...').start();

        try {
            spinner.text = 'Loading configuration...';
            const config = getConfig();

            spinner.succeed(chalk.green(`Using ${config.provider === 'vertexai' ? 'Vertex AI' : 'Ollama'}`));

            console.log(chalk.cyan('\nIndexing Parameters:'));
            console.log(chalk.gray(`  Repository: ${repoPath}`));
            console.log(chalk.gray(`  Collection: ${options.collection}`));
            console.log(chalk.gray(`  Chunk Size: ${options.chunkSize}`));
            console.log(chalk.gray(`  Overlap: ${options.overlap}\n`));

            spinner.start('Creating agent...');
            const agent = await createCodeAgent(config, {
                index: {
                    repoPath,
                }
            });

            spinner.succeed('Agent created');

            spinner.start('Indexing repository... (this may take a while)');
            const systemPrompt = [
                "Your role: index a repository path into a ChromaDB collection and return ONLY a JSON object.",
                "",
                "- Output MUST be ONLY valid JSON (no text, no comments, no markdown, no explanations).",
                "- You MUST call the 'index_repository' tool exactly once.",
                "",
                "SUCCESS JSON FORMAT:",
                "{",
                "  \"status\": \"success\",",
                "  \"collection\": \"<collection_name>\",",
                "  \"fileCount\": <number>,",
                "  \"files\": [\"path1\", \"path2\", ...]",
                "}",
                "",
                "ERROR JSON FORMAT:",
                "{",
                "  \"status\": \"error\",",
                "  \"reason\": \"<brief_cause>\"",
                "}",
                "",
            ].join("\n");


            const result = await agent.invoke({
                messages: [
                    {
                        role: "system", content: systemPrompt,
                    },
                    {
                        role: "user",
                        content: `Index the repository at '${repoPath}' into ChromaDB with collection name '${options.collection}', chunk size ${options.chunkSize}, and overlap ${options.overlap}`
                    }
                ]
            });


            spinner.succeed('Indexing complete!');

            const output = formatAgentResponse(result);
            displayOutput('Indexing Results', output, 'success');

        } catch (error) {
            spinner.fail('Indexing failed');
            console.error(chalk.red('\n❌ Error:'), error instanceof Error ? error.message : error);
            process.exit(1);
        }
    });


// List Command
program
    .command('list')
    .description('List all indexed files in the repository')
    .option('-c, --collection <name>', 'Collection name', 'code_repository')
    .action(async (options) => {
        const spinner = ora('Initializing...').start();

        try {
            spinner.text = 'Loading configuration...';
            const config = getConfig();
            spinner.succeed(chalk.green(`Using ${config.provider === 'vertexai' ? 'Vertex AI' : 'Ollama'}`));

            console.log(chalk.cyan('\nList Parameters:'));
            console.log(chalk.gray(`  Collection: ${options.collection}\n`));
            if (options.output) console.log(chalk.gray(`  Output: ${options.output}\n`));

            spinner.start('Creating agent...');
            const agent = await createCodeAgent(config, {
                list: true
            });
            spinner.succeed('Agent created');

            spinner.start('Retrieving indexed files...');
            const systemPrompt = [
                "Your role: Return a JSON object listing all indexed files in a ChromaDB collection.",
                "",
                "- Output MUST be ONLY valid JSON (no text, no comments, no markdown).",
                "- You MUST call the 'list_indexed_files' tool exactly once.",
                "",
                "FINAL JSON FORMAT ON SUCCESS:",
                "{",
                "  \"status\": \"success\",",
                "  \"collection\": \"<collection_name>\",",
                "  \"fileCount\": <number>,",
                "  \"files\": [\"path1\", \"path2\", ...]",
                "}",
                "",
                "FINAL JSON FORMAT ON ERROR:",
                "{",
                "  \"status\": \"error\",",
                "  \"reason\": \"<brief_cause>\"",
                "}",
                "",
            ].join("\n");

            const result = await agent.invoke({
                messages: [
                    {
                        role: "system", content: systemPrompt
                    },
                    {
                        role: "user",
                        content: `List all indexed files in collection '${options.collection}'`
                    }
                ]
            });


            spinner.succeed('Files retrieved!');

            const output = formatAgentResponse(result);
            displayOutput('Indexed Files', output, 'info');

        } catch (error) {
            spinner.fail('Listing failed');
            console.error(chalk.red('\n❌ Error:'), error instanceof Error ? error.message : error);
            process.exit(1);
        }
    });


// Ask Command
program
    .command('ask')
    .argument('<query>', 'Query to the agent regarding the provided collection')
    .description('Ask the agent questions in the context of the collection')
    .option('-c, --collection <name>', 'Collection name', 'code_repository')
    .option('-o, --output <path>', 'Allow the agent to output the result to a folder')
    .action(async (query: string, options) => {
        const spinner = ora('Initializing...').start();

        try {
            spinner.text = 'Loading configuration...';
            const config = getConfig();
            spinner.succeed(chalk.green(`Using ${config.provider === 'vertexai' ? 'Vertex AI' : 'Ollama'}`));

            console.log(chalk.cyan('\nQuery Parameters:'));
            console.log(chalk.gray(`  Collection: ${options.collection}`));
            options.output && console.log(chalk.gray(`  Output: ${options.output}`));
            console.log(chalk.gray(`  Query: ${query}\n`));

            spinner.start('Creating agent...');
            let
                toolsConfig: ToolsConfig = {
                    list: true,
                    search: true,
                };

            if (options.output) {
                toolsConfig = {
                    ...toolsConfig,
                    fileSystem: {
                        outputPath: options.output,
                    }
                }
            }

            const agent = await createCodeAgent(config, toolsConfig);
            spinner.succeed('Agent created');

            spinner.start('Asking the agent...');
            const systemPrompt = [
                "You are a system analyst and technical expert specializing in code analysis.",
                "Your job is to answer questions about a code repository stored in a ChromaDB collection.",
                "",
                "Available Tools:",
                "- list_indexed_files: Lists all files in the specified collection",
                "- search_repository: Searches for functions, classes, patterns, or content",
                ...(options?.output ? [
                    "- sandbox_file_system: Create folders/files in a sandboxed directory"
                ] : []),
                "",
                "Execution Rules:",
                "1. Use the tools silently to gather information. NEVER narrate or mention tool usage.",
                "2. Base all answers strictly on data retrieved from the collection.",
                ...(options?.output ? [
                    "3. Create all required files in the sandbox. DO NOT output file contents in your message.",
                    "4. Final reply must ONLY list the created files + short descriptions."
                ] : [
                    "3. Respond in natural language with detailed explanations.",
                    "4. Cite specific files/functions you found in the collection."
                ]),
                "",
                "Do NOT:",
                "- Do NOT narrate or describe tool usage",
                "- Do NOT guess or assume code structure",
                "- Do NOT answer without checking the collection first",
                "",
                "Your final message must contain ONLY the answer (and file list if output mode)."
            ].join("\n");

            const result = await agent.invoke({
                messages: [
                    { role: "system", content: systemPrompt },
                    {
                        role: "user",
                        content: `Regarding collection '${options.collection}', answer me this:\n\n${String(query)}`
                    }
                ]
            });

            spinner.succeed('Answer Generated');

            const output = formatAgentResponse(result);
            displayOutput('Answer', output, 'info');

        } catch (error) {
            spinner.fail('Failed Answering');
            console.error(chalk.red('\n❌ Error:'), error instanceof Error ? error.message : error);
            process.exit(1);
        }
    });

// Config Command
program
    .command('config')
    .description('Show current configuration')
    .action(() => {
        console.log('\n' + chalk.bold.cyan('⚙️  Current Configuration'));
        console.log('='.repeat(80) + '\n');

        const useVertexAI = process.env.USE_VERTEX_AI === 'true';

        console.log(chalk.bold('Provider:'));
        console.log(chalk.gray(`  ${useVertexAI ? '🌐 Vertex AI (Google Cloud)' : '🏠 Ollama (Local)'}\n`));

        if (useVertexAI) {
            console.log(chalk.bold('Vertex AI Settings:'));
            console.log(chalk.gray(`  Model: ${process.env.VERTEX_MODEL || 'gemini-1.5-flash'}`));
            console.log(chalk.gray(`  Embedding Model: ${process.env.VERTEX_EMBEDDING_MODEL || 'text-embedding-004'}`));
            console.log(chalk.gray(`  Credentials: ${process.env.GOOGLE_APPLICATION_CREDENTIALS || chalk.yellow('(using default auth)')}`));
            console.log(chalk.gray(`  API key: ${process.env.GOOGLE_API_KEY || chalk.yellow('(using default auth)')}`));
        } else {
            console.log(chalk.bold('Ollama Settings:'));
            console.log(chalk.gray(`  Model: ${process.env.OLLAMA_MODEL || 'qwen3:4b'}`));
            console.log(chalk.gray(`  Embedding Model: ${process.env.OLLAMA_EMBEDDING_MODEL || 'mxbai-embed-large'}`));
        }

        console.log(chalk.bold('\nGeneral Settings:'));
        console.log(chalk.gray(`  Temperature: ${process.env.TEMPERATURE || '0.7'}`));

        console.log(chalk.bold('\nConfiguration File Locations:'));
        console.log(chalk.gray(`  Script directory: ${__dirname}`));
        console.log(chalk.gray(`  Current directory: ${process.cwd()}`));

        console.log('\n' + '='.repeat(80) + '\n');
    });

// Parse arguments
program.parse();

export { program };