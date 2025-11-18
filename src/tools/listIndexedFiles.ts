import { tool } from "langchain";
import { ChromaClient, FloatInvertedIndexConfig, type Collection } from "chromadb";
import z from "zod";

// Tool to list indexed files
const createListIndexedFilesTool = (chromaClient: ChromaClient) => tool(
    async (input: {
        collectionName?: string;
    }): Promise<string> => {
        const {
            collectionName,
        } = input;

        try {
            console.log(`Listing indexed files in collection ${collectionName}`);
            const collection: Collection = await chromaClient.getCollection({ name: collectionName! });
            const results = await collection.get({});

            const files = new Set<string>();
            if (results.metadatas) {
                for (const metadata of results.metadatas) {
                    if (metadata) {
                        files.add(`filePath: ${metadata.filePath} normalizedPath: ${metadata.normalizedPath}`)
                    }
                }
            }

            console.log(`Found ${files.size} indexed files`);
            return `Indexed files (${files.size} total):\n${Array.from(files).sort().join("\n")}`;
        } catch (error) {
            const errorMessage = error instanceof Error ? error.message : String(error);
            console.error(`Error listing files: ${errorMessage}`);
            return `Error listing files: ${errorMessage}`;
        }
    },
    {
        name: "list_indexed_files",
        description: "List all files that have been indexed in the repository",
        schema: z.object({
            collectionName: z.string().describe("Name of the ChromaDB collection"),
        }),
    }
);

export default createListIndexedFilesTool;