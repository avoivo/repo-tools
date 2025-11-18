import { Embeddings } from "@langchain/core/embeddings";
import { Document, tool } from "langchain";
import { ChromaClient, type Collection, type Metadata } from "chromadb";
import { RecursiveCharacterTextSplitter } from "@langchain/textsplitters";
import { traverseRepository } from "../helpers.js";
import path from "path";
import z from "zod";
import type { FileInfo } from "../types.js";

// Tool to index repository into ChromaDB
const createIndexRepositoryTool = (embeddings: Embeddings, chromaClient: ChromaClient, userGivenRepoPath: string) => tool(
    async (input: {
        repoPath: string;
        collectionName?: string;
        chunkSize?: number;
        chunkOverlap?: number;
    }): Promise<string> => {
        const {
            repoPath,
            collectionName,
            chunkSize = 1000,
            chunkOverlap = 200
        } = input;

        try {
            console.log(`Starting to index repository at ${repoPath} into collection ${collectionName}`);

            // Check if embeddings are initialized
            if (!embeddings) {
                throw new Error('Embeddings not initialized. Call initializeModels() first.');
            }

            // Paranoia check
            if (repoPath !== userGivenRepoPath) {
                throw new Error('Path should be the same as the user given one');
            }

            // Create or get collection
            let collection: Collection;
            try {
                console.log(`Deleting existing collection ${collectionName} if it exists`);
                await chromaClient.deleteCollection({ name: collectionName! });
            } catch (e) {
                console.log(`Collection ${collectionName} does not exist, proceeding to create new one`);
            }

            const absoluteRoot = path.resolve(repoPath);
            const normalizedRoot = path.normalize(absoluteRoot);

            console.log(`Creating new collection ${collectionName}`);
            collection = await chromaClient.createCollection({
                name: collectionName!,
                metadata: {
                    "hnsw:space": "cosine",
                    "custom:root": normalizedRoot,
                },
            });

            const textSplitter = new RecursiveCharacterTextSplitter({
                chunkSize,
                chunkOverlap,
                separators: [
                    "\nclass ",
                    "\nfunction ",
                    "\nfunc ",
                    "\nconst ",
                    "\ntype ",
                    "\ninterface ",
                    "\n//",
                    "\n",
                    ""
                ],
            });

            let totalChunks: number = 0;
            const files: FileInfo[] = [];

            // Traverse repository
            console.log(`Traversing repository at ${repoPath}`);
            await traverseRepository(repoPath, repoPath, files);
            console.log(`Found ${files.length} files to index`);

            // Process files in batches
            const batchSize: number = 10;
            for (let i = 0; i < files.length; i += batchSize) {
                const batch: FileInfo[] = files.slice(i, i + batchSize);
                console.log(`Processing batch ${i / batchSize + 1} of ${Math.ceil(files.length / batchSize)}`);

                for (const file of batch) {
                    console.log(`Splitting file ${file.relativePath} into chunks`);

                    // Split file content into chunks
                    const chunks: Document[] = await textSplitter.createDocuments(
                        [file.content],
                        [{ filePath: file.relativePath }]
                    );

                    // Prepare data for ChromaDB
                    const ids: string[] = chunks.map((_: Document, idx: number) =>
                        `${file.relativePath}_chunk_${idx}`
                    );

                    const absolutePath = path.resolve(file.relativePath);
                    const normalizedPath = path.normalize(absolutePath);

                    const documents: string[] = chunks.map((chunk: Document) => chunk.pageContent);
                    const metadatas: Metadata[] = chunks.map((chunk: Document, idx: number) => ({
                        filePath: file.relativePath,
                        normalizedPath,
                        chunkIndex: idx,
                        totalChunks: chunks.length,
                        fileType: path.extname(file.relativePath),
                    } as Metadata));

                    // Generate embeddings
                    console.log(`Generating embeddings for ${chunks.length} chunks of ${file.relativePath}`);
                    const embeddingsArray: number[][] = await Promise.all(
                        documents.map((doc: string) => embeddings.embedQuery(doc))
                    );

                    // Add to ChromaDB
                    console.log(`Adding ${chunks.length} chunks to collection for ${file.relativePath}`);
                    await collection.add({
                        ids,
                        embeddings: embeddingsArray,
                        documents,
                        metadatas,
                    });

                    totalChunks += chunks.length;
                }
            }

            console.log(`Successfully indexed ${files.length} files (${totalChunks} chunks)`);

            return `Successfully indexed ${files.length} files (${totalChunks} chunks) from ${repoPath} into collection '${collectionName}. \n Files processed : \n${files.map(f => `\n${f.relativePath}`)} '
            `;
        } catch (error) {
            const errorMessage = error instanceof Error ? error.message : String(error);
            console.error(`Error indexing repository: ${errorMessage}`);
            return `Error indexing repository: ${errorMessage}`;
        }
    },
    {
        name: "index_repository",
        description: "Index a code repository into ChromaDB for semantic search. Must be called before querying the repository.",
        schema: z.object({
            repoPath: z.string().describe("Path to the repository to index"),
            collectionName: z.string().describe("Name of the ChromaDB collection"),
            chunkSize: z.number().optional().describe("Size of text chunks for splitting"),
            chunkOverlap: z.number().optional().describe("Overlap between chunks"),

        }),
    }
);

export default createIndexRepositoryTool;