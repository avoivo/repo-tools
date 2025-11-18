import { tool } from "langchain";
import fs from "fs";
import path from "path";
import z from "zod";
import { ChromaClient, Collection } from "chromadb";

function resolveSandboxedPath(root: string, relativePath: string): string {

    const absoluteRoot = path.resolve(root);
    const fullPath = path.resolve(absoluteRoot, relativePath);

    const normalizedRoot = path.normalize(absoluteRoot);
    const normalizedFull = path.normalize(fullPath);


    if (!normalizedFull.startsWith(normalizedRoot)) {
        throw new Error(`Sandbox violation: Access outside of ${absoluteRoot} is not allowed`);
    }

    return fullPath;
}


// tool to store files on the filesystem
const createFileSystemTool = (chromaClient: ChromaClient, outputPath?: string) =>
    tool(
        async (input: {
            collectionName?: string;
            action: "create_file" | "create_folder";
            relativePath: string;
            content?: string;
        }): Promise<string> => {
            const { collectionName, action, relativePath, content } = input;

            try {
                const collection: Collection = await chromaClient.getCollection({ name: collectionName! });
                const destinationRoot = outputPath ? outputPath : collection?.metadata?.["custom:root"] as string
                if (!destinationRoot) {
                    throw new Error("Destination root was not set.");
                }

                // Always sandbox and verify the resolved path
                const fullPath = resolveSandboxedPath(destinationRoot, relativePath);

                // Ensure the sandbox root exists (create it if not)
                if (!fs.existsSync(destinationRoot)) {
                    fs.mkdirSync(destinationRoot, { recursive: true });
                    console.log(`📁 Created sandbox root: ${destinationRoot}`);
                }



                if (action === "create_folder") {
                    fs.mkdirSync(fullPath, { recursive: true });
                    return `✅ Created folder: ${path.relative(destinationRoot, fullPath)}`;
                }

                if (action === "create_file") {
                    const dir = path.dirname(fullPath);
                    fs.mkdirSync(dir, { recursive: true });
                    fs.writeFileSync(fullPath, content ?? "", "utf-8");
                    return `✅ Created file: ${path.relative(destinationRoot, fullPath)}`;
                }

                throw new Error(`Unsupported action: ${action}`);
            } catch (error) {
                const errorMessage = error instanceof Error ? error.message : String(error);
                console.error(`❌ Sandbox FileSystemTool error: ${errorMessage}`);
                return `❌ Error performing sandboxed file operation: ${errorMessage}`;
            }
        },
        {
            name: "sandbox_file_system",
            description:
                "Safely create files or folders inside a sandboxed destination directory. Automatically creates the sandbox root if missing, and blocks access outside it.",
            schema: z.object({
                collectionName: z.string().describe("Name of the ChromaDB collection"),
                action: z.enum(["create_file", "create_folder"]).describe("Whether to create a file or folder"),
                relativePath: z
                    .string()
                    .describe("Path relative to the sandbox root. Path traversal outside the sandbox is blocked."),
                content: z.string().optional().describe("Content for the file (only for create_file)"),
            }),
        }
    );

export default createFileSystemTool;
