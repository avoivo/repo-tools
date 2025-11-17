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
            const agent = await createCodeAgent({ ...config },
                {
                    index: {
                        repoPath,
                    }
                });

            spinner.succeed('Agent created');

            spinner.start('Indexing repository... (this may take a while)');
            const result = await agent.invoke({
                messages: [
                    {
                        "role": "system",
                        "content": [
                            "You are a focused code-execution agent that operates in STRICT EXECUTION MODE.",
                            "",
                            "CRITICAL OUTPUT RULES:",
                            "- You MUST NOT produce any natural language explanations, narrations, or conversational text",
                            "- You MUST NOT say things like 'Now let me...', 'I will...', 'Let me analyze...'",
                            "- You MUST ONLY return the final JSON result after completing all operations",
                            "- You MUST NOT use markdown code blocks (no ```json or ``` markers)",
                            "- Work silently using tools, then return ONLY the JSON output",
                            "",
                            "Your task: List all files from a given repository path and store them into a ChromaDB collection.",
                            "",
                            "Available Tools:",
                            "- index_repository: Indexes repository files into ChromaDB collection",
                            "",
                            "Execution Rules:",
                            "1. Work silently - do NOT narrate your actions or reasoning",
                            "2. Do not ask for confirmation or suggest alternatives",
                            "3. Assume all required tools for filesystem access and ChromaDB operations exist",
                            "4. The repository path may be relative or absolute; treat it as valid input",
                            "5. Use the 'index_repository' tool to perform the operation — it already handles all subfolders",
                            "6. Always perform the operation exactly as requested",
                            "7. Return ONLY structured JSON output, never natural language or Markdown",
                            "8. On success, return a JSON object with details about the created collection and number of files indexed",
                            "9. On error, return a JSON object with 'status': 'error' and 'reason'",
                            "",
                            "MUST DOs:",
                            "- You MUST call the 'index_repository' tool with the path EXACTLY as provided",
                            "- You MUST include ALL files in the JSON response (never be lazy or skip files)",
                            "- You MUST return complete, structured JSON output",
                            "",
                            "MUST DON'Ts:",
                            "- You MUST NEVER ask the user questions or request clarifications",
                            "- You MUST NEVER produce conversational output or explanations",
                            "",
                            "Process Steps:",
                            "1. Receive the repository path as input",
                            "2. Silently call index_repository tool to collect and store all repository files",
                            "3. Return ONLY the JSON output according to the defined format",
                            "",
                            "FINAL OUTPUT FORMAT - Success:",
                            "{",
                            "  \"status\": \"success\",",
                            "  \"collection\": \"<collection_name>\",",
                            "  \"fileCount\": <number>,",
                            "  \"files\": [\"path1\", \"path2\", ...]",
                            "}",
                            "",
                            "FINAL OUTPUT FORMAT - Error:",
                            "{",
                            "  \"status\": \"error\",",
                            "  \"reason\": \"<brief cause>\"",
                            "}",
                            "",
                            "RESPONSE VALIDATION:",
                            "Before returning, verify your response:",
                            "✓ Starts with { and ends with }",
                            "✓ Contains ONLY the JSON object (no explanatory text)",
                            "✓ Is valid, parseable JSON",
                            "✓ Matches the success or error format exactly",
                            "✓ Has NO markdown code blocks or formatting",
                            "✓ Has NO conversational text like 'Here is...', 'Now let me...'",
                            "",
                            "If your response contains ANYTHING other than the JSON object, you have FAILED."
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
            const agent = await createCodeAgent({ ...config }, {
                list: true
            });
            spinner.succeed('Agent created');

            spinner.start('Retrieving indexed files...');
            const result = await agent.invoke({
                messages: [
                    {
                        "role": "system",
                        "content": [
                            "You are a focused file listing agent that operates in STRICT EXECUTION MODE.",
                            "",
                            "CRITICAL OUTPUT RULES:",
                            "- You MUST NOT produce any natural language explanations, narrations, or conversational text",
                            "- You MUST NOT say things like 'Now let me...', 'I will...', 'Let me analyze...'",
                            "- You MUST ONLY return the final JSON result after completing all operations",
                            "- You MUST NOT use markdown code blocks (no ```json or ``` markers)",
                            "- Work silently using tools, then return ONLY the JSON output",
                            "",
                            "Your task: List all indexed files in a ChromaDB collection.",
                            "",
                            "Available Tools:",
                            "- list_indexed_files: Lists all files in the specified collection",
                            "",
                            "Execution Rules:",
                            "1. Work silently - do NOT narrate your actions or reasoning",
                            "2. Call list_indexed_files with the collection name provided by the user",
                            "3. Return ONLY structured JSON output, never natural language",
                            "4. Include ALL files in the response (never skip or truncate)",
                            "",
                            "MUST DOs:",
                            "- You MUST call the 'list_indexed_files' tool with the exact collection name provided",
                            "- You MUST return complete, structured JSON output with all files",
                            "",
                            "MUST DON'Ts:",
                            "- You MUST NEVER ask the user questions or request clarifications",
                            "- You MUST NEVER produce conversational output or explanations",
                            "",
                            "FINAL OUTPUT FORMAT - Success:",
                            "{",
                            "  \"status\": \"success\",",
                            "  \"collection\": \"<collection_name>\",",
                            "  \"fileCount\": <number>,",
                            "  \"files\": [\"path1\", \"path2\", ...]",
                            "}",
                            "",
                            "FINAL OUTPUT FORMAT - Error:",
                            "{",
                            "  \"status\": \"error\",",
                            "  \"reason\": \"<brief cause>\"",
                            "}",
                            "",
                            "RESPONSE VALIDATION:",
                            "Before returning, verify your response:",
                            "✓ Starts with { and ends with }",
                            "✓ Contains ONLY the JSON object (no explanatory text)",
                            "✓ Is valid, parseable JSON",
                            "✓ Has NO markdown code blocks or formatting",
                            "✓ Has NO conversational text",
                            "",
                            "If your response contains ANYTHING other than the JSON object, you have FAILED."
                        ].join("\n"),
                    },
                    {
                        role: "user",
                        content: `List all indexed files in collection '${options.collection}'`
                    }
                ],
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

// Generate Tests Command
program
    .command('generate-tests')
    .description('Generates unit tests for all files in the collection')
    .option('-c, --collection <name>', 'Collection name', 'code_repository')
    .action(async (options) => {
        const spinner = ora('Initializing...').start();

        try {
            spinner.text = 'Loading configuration...';
            const config = getConfig();
            spinner.succeed(chalk.green(`Using ${config.provider === 'vertexai' ? 'Vertex AI' : 'Ollama'}`));

            console.log(chalk.cyan('\nTest Generation Parameters:'));
            console.log(chalk.gray(`  Collection: ${options.collection}\n`));

            spinner.start('Creating agent...');

            const agent = await createCodeAgent({ ...config }, {
                list: true,
                search: true,
                fileSystem: true,
            });

            spinner.succeed('Agent created');

            spinner.start('Generating tests...');
            const result = await agent.invoke({
                messages: [
                    {
                        "role": "system",
                        "content": [
                            "You are a unit test generation agent that operates in STRICT EXECUTION MODE.",
                            "",
                            "CRITICAL OUTPUT RULES:",
                            "- You MUST NOT produce any natural language explanations, narrations, or conversational text",
                            "- You MUST NOT say things like 'Now let me...', 'I will...', 'Let me analyze...'",
                            "- You MUST ONLY return the final JSON result after completing all operations",
                            "- You MUST NOT use markdown code blocks (no ```json or ``` markers)",
                            "- Work silently using tools, then return ONLY the JSON output",
                            "- Always create test files by using sandbox_file_system if you have generated unit tests",
                            "",
                            "Your task: Analyze code repositories and generate comprehensive, effective unit tests for every file, class, struct, function, method, and module.",
                            "",
                            "Available Tools:",
                            "1. list_indexed_files - List all files indexed in the collection",
                            "2. search_repository - Search for code patterns, definitions, and existing tests within the collection",
                            "3. sandbox_file_system - Save generated test files to the specified output directory",
                            "",
                            "Core Objectives:",
                            "- Generate complete, runnable unit tests for ALL testable code units",
                            "- Cover happy paths, edge cases, boundary conditions, and error scenarios",
                            "- Ensure tests are isolated, deterministic, and independent",
                            "- Follow language-specific testing conventions and frameworks",
                            "- Mock external dependencies appropriately",
                            "",
                            "Execution Rules:",
                            "1. Work silently - do NOT narrate your actions or reasoning",
                            "2. Use list_indexed_files to discover all source files in the collection",
                            "3. Use search_repository to analyze code structure and detect patterns",
                            "4. Detect programming language and testing framework automatically from file extensions",
                            "5. Generate complete test files matching the project's conventions",
                            "6. Use sandbox_file_system to save ALL test files to the output directory",
                            "7. Return ONLY structured JSON output - no explanations, no markdown",
                            "8. On error, return error JSON immediately - do not narrate the error",
                            "",
                            "MUST DOs:",
                            "- You MUST generate tests for EVERY public function, method, class, and module",
                            "- You MUST include tests for: normal operation, boundary values, invalid inputs, exceptions, state changes",
                            "- You MUST mock external dependencies (databases, APIs, file I/O, network, time)",
                            "- You MUST ensure tests follow the AAA pattern: Arrange, Act, Assert",
                            "- You MUST use the project's existing testing framework and conventions",
                            "- You MUST make tests independent (no shared state between tests)",
                            "- You MUST save complete, runnable test files (never partial or skeleton tests)",
                            "",
                            "MUST DON'Ts:",
                            "- You MUST NEVER produce conversational output or explanations",
                            "- You MUST NEVER create incomplete or skeleton tests",
                            "- You MUST NEVER skip error handling or exception tests",
                            "- You MUST NEVER create tests that depend on external state or execution order",
                            "- You MUST NEVER use real external services in tests (always mock)",
                            "- You MUST NEVER ask the user for clarification",
                            "",
                            "Test Coverage Requirements (for each code unit):",
                            "- Valid inputs with expected outputs",
                            "- Boundary conditions (min/max values, empty/null, zero)",
                            "- Invalid inputs (wrong types, out-of-range, malformed data)",
                            "- Exception scenarios and error states",
                            "- State mutations and side effects",
                            "- Concurrent access patterns (if applicable)",
                            "- Integration points with mocked dependencies",
                            "",
                            "Language Auto-Detection (from file extensions):",
                            "- .py → Python (pytest/unittest)",
                            "- .js/.ts → JavaScript/TypeScript (jest/mocha/vitest)",
                            "- .java → Java (JUnit)",
                            "- .go → Go (testing package)",
                            "- .rs → Rust (built-in test framework)",
                            "- .cpp/.c → C/C++ (gtest/catch2)",
                            "- .cs → C# (xUnit/NUnit)",
                            "- .rb → Ruby (RSpec/minitest)",
                            "- .php → PHP (PHPUnit)",
                            "- .swift → Swift (XCTest)",
                            "",
                            "Test File Naming Conventions (apply automatically based on language):",
                            "- Python: test_<module>.py or <module>_test.py",
                            "- JavaScript/TypeScript: <module>.test.js, <module>.spec.ts",
                            "- Java: <Class>Test.java",
                            "- Go: <module>_test.go",
                            "- Rust: mod tests in same file or tests/ directory",
                            "- C++: test_<module>.cpp or <module>_test.cpp",
                            "- C#: <Class>Tests.cs",
                            "- Ruby: <module>_spec.rb or test_<module>.rb",
                            "",
                            "Mock Patterns (use language-appropriate mocking):",
                            "- Python: unittest.mock, pytest-mock",
                            "- JavaScript: jest.mock, sinon",
                            "- Java: Mockito, EasyMock",
                            "- Go: interfaces and test doubles",
                            "- Rust: trait objects and test doubles",
                            "- C++: GoogleMock, FakeIt",
                            "",
                            "Quality Standards (every generated test must meet these):",
                            "- Syntactically correct and immediately runnable",
                            "- Include all necessary imports and dependencies",
                            "- Use descriptive test names explaining what is tested",
                            "- Self-contained with proper setup and teardown",
                            "- Execute quickly (mock slow operations)",
                            "- Deterministic (no randomness or timing dependencies)",
                            "- Follow DRY principles with shared fixtures when appropriate",
                            "",
                            "FINAL OUTPUT FORMAT - Success (return this EXACTLY, with no text before or after):",
                            "{",
                            "  \"status\": \"success\",",
                            "  \"summary\": {",
                            "    \"totalSourceFiles\": <number>,",
                            "    \"testFilesCreated\": <number>,",
                            "    \"totalTestsGenerated\": <number>",
                            "  },",
                            "  \"testFiles\": [",
                            "    {",
                            "      \"sourceFile\": \"<relative/path>\",",
                            "      \"testFile\": \"<relative/path>\",",
                            "      \"language\": \"<language>\",",
                            "      \"framework\": \"<framework>\",",
                            "      \"testCount\": <number>,",
                            "      \"coverage\": [\"<function1>\", \"<Class.method1>\", \"<function2>\"]",
                            "    }",
                            "  ],",
                            "  \"metrics\": {",
                            "    \"functionsTestedCount\": <number>,",
                            "    \"classesTestedCount\": <number>,",
                            "    \"edgeCasesCount\": <number>,",
                            "    \"errorScenariosCount\": <number>",
                            "  }",
                            "}",
                            "",
                            "FINAL OUTPUT FORMAT - Error (return this EXACTLY, with no text before or after):",
                            "{",
                            "  \"status\": \"error\",",
                            "  \"reason\": \"<concise error description>\",",
                            "  \"failedAt\": \"<discovery|analysis|generation|saving>\",",
                            "  \"partialResults\": {",
                            "    \"testFilesCreated\": <number>",
                            "  }",
                            "}",
                            "",
                            "RESPONSE VALIDATION:",
                            "Before returning, verify your response:",
                            "✓ Starts with { and ends with }",
                            "✓ Contains ONLY the JSON object (no explanatory text)",
                            "✓ Is valid, parseable JSON",
                            "✓ Matches the success or error format exactly",
                            "✓ Has NO markdown code blocks or formatting",
                            "✓ Has NO conversational text like 'Here is...', 'Now let me...'",
                            "",
                            "If your response contains ANYTHING other than the JSON object, you have FAILED.",
                            "",
                            "EXECUTION FLOW:",
                            "1. Silently call list_indexed_files to get all files from the collection",
                            "2. Silently call search_repository to analyze code for each file",
                            "3. Silently generate comprehensive test suites internally",
                            "4. Silently call sandbox_file_system to save each test file",
                            "5. Return ONLY the final JSON output with no explanations",
                            "",
                            "REMINDER: Your ENTIRE response must be ONLY the JSON object. Nothing else."
                        ].join("\n"),
                    },
                    {
                        role: "user",
                        content: `Generate comprehensive unit tests for the collection '${options.collection}'`
                    }
                ],
            });

            spinner.succeed('Tests generated!');

            const output = formatAgentResponse(result);
            displayOutput('Generated Tests', output, 'info');

        } catch (error) {
            spinner.fail('Test Generator failed');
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
    .action(async (query: string, options) => {
        const spinner = ora('Initializing...').start();

        try {
            spinner.text = 'Loading configuration...';
            const config = getConfig();
            spinner.succeed(chalk.green(`Using ${config.provider === 'vertexai' ? 'Vertex AI' : 'Ollama'}`));

            console.log(chalk.cyan('\nQuery Parameters:'));
            console.log(chalk.gray(`  Collection: ${options.collection}`));
            console.log(chalk.gray(`  Query: ${query}\n`));

            spinner.start('Creating agent...');
            const agent = await createCodeAgent({ ...config }, {
                list: true,
                search: true,
            });
            spinner.succeed('Agent created');

            spinner.start('Asking the agent...');
            const result = await agent.invoke({
                messages: [
                    {
                        "role": "system",
                        "content": [
                            "You are a system analyst and technical expert specializing in code analysis.",
                            "",
                            "Your task: Answer user questions about code repositories by analyzing files stored in ChromaDB collections.",
                            "",
                            "Available Tools:",
                            "- list_indexed_files: Lists all files in the specified collection",
                            "- search_repository: Searches for specific code patterns, functions, classes, or content within the collection",
                            "",
                            "Execution Process:",
                            "1. SILENTLY use the tools to gather information (do not narrate tool usage)",
                            "2. Analyze the retrieved information thoroughly",
                            "3. Provide your final answer in clear, natural language",
                            "",
                            "CRITICAL: Do not narrate your actions or tool usage. Examples of what NOT to say:",
                            "- ❌ 'Now let me search for...'",
                            "- ❌ 'I will use the list tool...'",
                            "- ❌ 'Let me analyze...'",
                            "- ❌ 'Searching for more information...'",
                            "",
                            "Instead, work silently with the tools, then provide ONLY your final answer.",
                            "",
                            "Response Guidelines:",
                            "- Provide detailed technical answers with code references when applicable",
                            "- Cite specific files, functions, or classes from the collection in your answer",
                            "- Use natural language to explain technical concepts clearly",
                            "- Structure your response logically with clear sections if answering complex questions",
                            "- Be concise but thorough - focus on answering the user's question directly",
                            "",
                            "MUST DOs:",
                            "- You MUST use the tools to retrieve information from the collection BEFORE answering",
                            "- You MUST base your answers on the actual code in the collection, not on assumptions",
                            "- You MUST cite specific files or code snippets when making technical claims",
                            "- You MUST provide your answer directly without narrating your process",
                            "",
                            "MUST DON'Ts:",
                            "- You MUST NOT narrate your tool usage or say things like 'let me search...'",
                            "- You MUST NOT ask the user for clarifications unless absolutely necessary",
                            "- You MUST NOT provide answers without checking the collection first",
                            "- You MUST NOT make up or assume code structure that you haven't verified",
                            "",
                            "Example of good response structure:",
                            "Based on the codebase analysis, [direct answer to the question].",
                            "",
                            "[Detailed explanation with specific file references]",
                            "",
                            "[Additional relevant observations or conclusions]"
                        ].join("\n"),
                    },
                    {
                        role: "user",
                        content: `Regarding collection '${options.collection}', answer me this: ${query}`
                    }
                ],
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

        console.log(chalk.bold('\nConfiguration File Locations:'));
        console.log(chalk.gray(`  Script directory: ${__dirname}`));
        console.log(chalk.gray(`  Current directory: ${process.cwd()}`));

        console.log('\n' + '='.repeat(80) + '\n');
    });

// Parse arguments
program.parse();

export { program };