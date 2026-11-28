import { createORPCClient } from "@orpc/client";
import { RPCLink } from "@orpc/client/fetch";
import type { ContractRouterClient } from "@orpc/contract";
import { RPC_PATH, type contract } from "./contract";

export type ApiClient = ContractRouterClient<typeof contract>;

export function createApiClient(origin: string | URL): ApiClient {
  return createORPCClient(new RPCLink({ url: new URL(RPC_PATH, origin).href }));
}
