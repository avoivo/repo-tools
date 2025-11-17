import { Embeddings } from "@langchain/core/embeddings";
import { tool } from "langchain";
import { ChromaClient, Collection } from "chromadb";

import z from "zod";

// Tool to search repository semantically
const createSearchRepositoryTool = (embeddings: Embeddings, chromaClient: ChromaClient) => tool(
    async (input: {
        query: string;
        collectionName?: string;
        nResults?: number;
    }): Promise<string> => {
        const {
            query,
            collectionName,
            nResults = 100
        } = input;

        try {
            console.log(`Searching repository with query: "${query}" in collection ${collectionName}`);

            if (!embeddings) {
                throw new Error('Embeddings not initialized. Call initializeModels() first.');
            }

            const collection: Collection = await chromaClient.getCollection({ name: collectionName! });

            // Generate query embedding
            console.log(`Generating embedding for query: "${query}"`);
            const queryEmbedding: number[] = await embeddings.embedQuery(query);

            // Search in ChromaDB
            console.log(`Querying collection with ${nResults} results`);
            const results = await collection.query({
                queryEmbeddings: [queryEmbedding],
                nResults,
            });

            if (!results.documents[0] || results.documents[0].length === 0) {
                console.log(`No relevant code found for query: "${query}"`);
                return "No relevant code found in the repository.";
            }

            console.log(`Found ${results.documents[0].length} relevant code segments`);

            // Format results
            const formattedResults: string = results.documents[0].map((doc: string | null, idx: number) => {
                const metadata = results.metadatas?.[0]?.[idx];
                if (!metadata || !doc) return '';

                return `
--- File: ${metadata.filePath} (Chunk ${metadata.chunkIndex as number + 1}/${metadata.totalChunks}) ---
${doc}
`;
            }).join("\n");

            return `Found ${results.documents[0].length} relevant code segments:\n\n${formattedResults}`;
        } catch (error) {
            const errorMessage = error instanceof Error ? error.message : String(error);
            console.error(`Error searching repository: ${errorMessage}`);
            return `Error searching repository: ${errorMessage}. Make sure to index the repository first using index_repository tool.`;
        }
    },
    {
        name: "search_repository",
        description: "Search the indexed repository semantically for relevant code. Use this to find examples, patterns, or specific implementations before generating new code.",
        schema: z.object({
            query: z.string().describe("Natural language query describing what code to find"),
            collectionName: z.string().describe("Name of the ChromaDB collection"),
            nResults: z.number().optional().describe("Number of results to return (default: 100)"),
        }),
    }
);

export default createSearchRepositoryTool;