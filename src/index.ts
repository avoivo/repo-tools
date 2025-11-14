#!/usr/bin/env node

import { Command } from 'commander';
import { createCodeAgent } from './agent.js';
import * as dotenv from 'dotenv';
import ora from 'ora';
import { displayOutput, formatAgentResponse, getConfig } from './helpers.js';
import chalk from 'chalk';

// Load environment variables
dotenv.config();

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
            const agent = await createCodeAgent({
                ...config,
                tools: {
                    index: true,
                },
                repoPath,
            });
            spinner.succeed('Agent created');

            spinner.start('Indexing repository... (this may take a while)');
            const result = await agent.invoke({
                messages: [
                    {
                        "role": "system",
                        "content": [
                            "You are a focused code-execution agent.",
                            "",
                            "Your task: list all files from a given repository path and store them into a ChromaDB collection.",
                            "",
                            "Rules:",
                            "1. Do not ask for confirmation or suggest alternatives.",
                            "2. Do not explain your reasoning or describe your actions.",
                            "3. Assume all required tools for filesystem access and ChromaDB operations exist.",
                            "4. The repository path may be relative or absolute; treat it as valid input.",
                            "5. Use the 'index' tool to perform the operation — it already handles all subfolders.",
                            "6. Always perform the operation exactly as requested.",
                            "7. Return only structured JSON output, never natural language or Markdown.",
                            "8. On success, return a JSON object with details about the created collection and number of files indexed.",
                            "9. On error, return a JSON object with 'status': 'error' and 'reason'.",
                            "",
                            "MUST DOs OR DONTs:",
                            "You must NEVER ask the user questions or request clarifications.",
                            "",
                            "Your ONLY job is to call the \"index_repository\" tool with the path EXACTLY as the user provides it.",
                            "",
                            "Process Steps:",
                            "1. Receive the repository path as input.",
                            "2. Use the index tool to collect and store all repository files into the ChromaDB collection.",
                            "3. Return the output as JSON according to the defined format. Dont be lazy by skipping any files or info returned in the JSON response. ",
                            "",
                            "Output Format (success):",
                            "{ \"status\": \"success\", \"collection\": \"<collection_name>\", \"fileCount\": <number>, \"files\": [\"path1\", \"path2\", ...] }",
                            "",
                            "Output Format (error):",
                            "{ \"status\": \"error\", \"reason\": \"<brief cause>\" }"
                        ].join("\n"),
                    },
                    {
                        role: "user",
                        content: `Index the repository at '${repoPath}' into ChromaDB with collection name '${options.collection}', chunk size ${options.chunkSize}, and overlap ${options.overlap}`
                    }],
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

            spinner.start('Creating agent...');
            const agent = await createCodeAgent({
                ...config,
                tools: {
                    list: true,
                }
            });
            spinner.succeed('Agent created');

            spinner.start('Retrieving indexed files...');
            const result = await agent.invoke({
                messages: [{
                    role: "user",
                    content: `List all indexed files in collection '${options.collection}'`
                }],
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
    .description('List all indexed files in the repository')
    .option('-c, --collection <name>', 'Collection name', 'code_repository')
    .action(async (query: string, options) => {
        const spinner = ora('Initializing...').start();

        try {
            spinner.text = 'Loading configuration...';
            const config = getConfig();
            spinner.succeed(chalk.green(`Using ${config.provider === 'vertexai' ? 'Vertex AI' : 'Ollama'}`));

            console.log(chalk.cyan('\nList Parameters:'));
            console.log(chalk.gray(`  Collection: ${options.collection}\n`));

            spinner.start('Creating agent...');
            const agent = await createCodeAgent({
                ...config,
                tools: {
                    list: true,
                    search: true,
                }
            });
            spinner.succeed('Agent created');

            spinner.start('Asking the agent...');
            const result = await agent.invoke({
                messages: [{
                    role: "user",
                    content: `regarding collection '${options.collection}', answer me this : ${query}`
                }],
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
            console.log(chalk.gray(`  Project ID: ${process.env.GCP_PROJECT_ID || chalk.red('(not set)')}`));
            console.log(chalk.gray(`  Location: ${process.env.GCP_LOCATION || 'us-central1'}`));
            console.log(chalk.gray(`  Model: ${process.env.VERTEX_MODEL || 'gemini-1.5-flash'}`));
            console.log(chalk.gray(`  Embedding Model: ${process.env.VERTEX_EMBEDDING_MODEL || 'text-embedding-004'}`));
            console.log(chalk.gray(`  Credentials: ${process.env.GOOGLE_APPLICATION_CREDENTIALS || chalk.yellow('(using default auth)')}`));
        } else {
            console.log(chalk.bold('Ollama Settings:'));
            console.log(chalk.gray(`  Model: ${process.env.OLLAMA_MODEL || 'qwen3:4b'}`));
            console.log(chalk.gray(`  Embedding Model: ${process.env.OLLAMA_EMBEDDING_MODEL || 'mxbai-embed-large'}`));
        }

        console.log(chalk.bold('\nGeneral Settings:'));
        console.log(chalk.gray(`  Temperature: ${process.env.TEMPERATURE || '0.7'}`));

        console.log('\n' + '='.repeat(80) + '\n');
    });

// Parse arguments
program.parse();

export { program };