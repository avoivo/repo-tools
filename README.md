# AI-Powered Code Repository Analysis Tool

This tool, `repo-tools`, provides a command-line interface to analyze and interact with code repositories using the power of large language models (LLMs). It allows you to index a repository, ask questions about the code, and generate files based on the analysis.

## Prerequisites
- **ChromaDb** local instance
1.  **Pull the ChromaDB image from Docker Hub:**
    ```bash
    docker pull chromadb/chroma
    ```

2.  **Run the ChromaDB container:**
    ```bash
    docker run -p 8000:8000 chromadb/chroma
    ```
    This will start a ChromaDB server on `http://localhost:8000`.
- **ollama** fpr usage of local or cloud models

## Features

- **Index Repository**: Recursively traverses a directory, splits code files into manageable chunks, and stores their embeddings in a ChromaDB collection for efficient semantic search.
- **Ask Questions**: Leverages an AI agent (powered by either Vertex AI or a local Ollama instance) to answer questions about the indexed codebase.
- **File Generation**: The agent can create new files and directories in a sandboxed environment based on your requests.
- **Flexible Configuration**: Supports both global and project-specific configurations for AI providers and model settings.
- **Supported AI Providers**:
    - Google Vertex AI (Gemini models)
    - Ollama (local models)

## Commands

The tool is organized into several commands:

- `repo-tools index <path>`: Indexes the code repository at the specified path.
  - `-c, --collection <name>`: Specifies the ChromaDB collection name (default: `code_repository`).
  - `-s, --chunk-size <number>`: Sets the chunk size for text splitting (default: 1000).
  - `-o, --overlap <number>`: Sets the chunk overlap size (default: 200).

- `repo-tools list`: Lists all the files that have been indexed in a collection.
  - `-c, --collection <name>`: Specifies the collection to list files from (default: `code_repository`).

- `repo-tools ask "<query>"`: Asks a question to the AI agent about the code in a collection.
  - `-c, --collection <name>`: Specifies the collection to query (default: `code_repository`).
  - `-o, --output <path>`: (Optional) Specifies a directory where the agent is allowed to create files.

- `repo-tools config`: Displays the current configuration settings.

## Setup

1.  **Installation**:
    ```bash
    npm install
    npm run instal-cli
    ```

2.  **Configuration**:
    Run the interactive setup wizard:
    ```bash
    repo-tools-setup
    ```
    This script will guide you through setting up your preferred AI provider (Vertex AI or Ollama) and other model parameters. Your settings will be saved to a `repo-tools.env` file.

## Usage Example

1.  **Index a repository**:
    ```bash
    repo-tools index /path/to/your/project -c my_project_collection
    ```

2.  **Ask a question about the code**:
    ```bash
    repo-tools ask "What is the main purpose of the `Agent` class?" -c my_project_collection
    ```

3.  **Generate a file**:
    ```bash
    repo-tools ask "Generate a Dockerfile for this application." -c my_project_collection -o ./generated_files
    ```
