import { BlobOptions } from "buffer";

export interface BaseModelConfig {
    model: string;
    embeddingModel: string;
    temperature?: number;
    topP?: number;
    tools?: {
        index?: Boolean;
        list?: Boolean;
        search?: Boolean;
        fileSystem?: Boolean;
    }
    repoPath?: string;
}

export interface OllamaConfig extends BaseModelConfig {
    provider: 'ollama';
}

export interface VertexAIConfig extends BaseModelConfig {
    provider: 'vertexai';
    location: string;
    credentials?: string | undefined;
}

export type ModelConfig = OllamaConfig | VertexAIConfig;

export interface FileInfo {
    path: string;
    content: string;
    relativePath: string;
}
