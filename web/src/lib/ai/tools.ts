import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { createMcpServer } from "../mcp/server";

export async function connectGenieTools(token: string, requestBudget?: number) {
  const server = createMcpServer(token, requestBudget);

  const client = new Client({
    name: "twiggy-genie-agent",
    version: "1.0.0",
  });

  const [clientTransport, serverTransport] =
    InMemoryTransport.createLinkedPair();

  try {
    await server.connect(serverTransport);
    await client.connect(clientTransport);

    return {
      client,

      async close() {
        try {
          await client.close();
        } finally {
          await server.close();
        }
      },
    };
  } catch (error) {
    try {
      await client.close();
    } finally {
      await server.close();
    }

    throw error;
  }
}