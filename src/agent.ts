import { createAgent, ReactAgent } from "langchain";
import { ChatOllama, OllamaEmbeddings } from "@langchain/ollama";
import { ChatVertexAI, VertexAIEmbeddings } from "@langchain/google-vertexai";
import { ChromaClient } from "chromadb";
import { BaseChatModel } from "@langchain/core/language_models/chat_models";
import { Embeddings } from "@langchain/core/embeddings";
import { ToolsConfig, type ModelConfig } from "./types.js";
import createIndexRepositoryTool from "./tools/indexRepository.js";
import createListIndexedFilesTool from "./tools/listIndexedFiles.js";
import createSearchRepositoryTool from "./tools/searchRepository.js";
import createFileSystemTool from "./tools/fileSystem.js";

// Initialize ChromaDB client
const chromaClient = new ChromaClient();

// Global variables for model and embeddings (will be initialized based on config)
let model: BaseChatModel;
let embeddings: Embeddings;

// Helper function to initialize models based on configuration
async function initializeModels(config: ModelConfig): Promise<void> {
    console.log(`Initializing models with provider: ${config.provider}`);

    if (config.provider === 'ollama') {
        console.log(`Using Ollama with model: ${config.model}, embeddings: ${config.embeddingModel}`);

        model = new ChatOllama({
            model: config.model,
            temperature: config.temperature ?? 0.7,
            topP: config.topP ?? 0.7,
        });

        embeddings = new OllamaEmbeddings({
            model: config.embeddingModel,
        });
    } else if (config.provider === 'vertexai') {
        console.log(`Using Vertex AI with model: ${config.model}, embeddings: ${config.embeddingModel}`);

        // Set credentials if provided
        if (config.credentials) {
            process.env.GOOGLE_APPLICATION_CREDENTIALS = config.credentials;
            console.log(`Using credentials from: ${config.credentials}`);
        }

        model = new ChatVertexAI({
            model: config.model,
            temperature: config.temperature ?? 0.7,
            location: config.location,
        });

        embeddings = new VertexAIEmbeddings({
            model: config.embeddingModel,
            location: config.location,
        });
    } else {
        throw new Error(`Unsupported provider: ${(config as any).provider}`);
    }

    console.log('Models initialized successfully');
}


// Function to create agent with specified configuration
async function createCodeAgent(config: ModelConfig, toolsConfig: ToolsConfig): Promise<ReactAgent> {
    await initializeModels(config);

    const tools = [];

    if (toolsConfig.index && toolsConfig.index.repoPath) {
        tools.push(createIndexRepositoryTool(embeddings, chromaClient, toolsConfig.index.repoPath))
    }

    if (toolsConfig.list) {
        tools.push(createListIndexedFilesTool(chromaClient))
    }

    if (toolsConfig.search) {
        tools.push(createSearchRepositoryTool(embeddings, chromaClient))
    }

    if (toolsConfig.fileSystem) {
        tools.push(createFileSystemTool(chromaClient))
    }

    const agent: ReactAgent = createAgent({
        model: model,
        tools,
    });

    return agent;
}

export {
    createCodeAgent,
};
