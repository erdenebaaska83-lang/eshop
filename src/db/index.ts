import "server-only";
import { Pool } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-serverless";
import * as schema from "./schema";

// Pooled URL for app traffic; WebSocket Pool so transactions work (checkout, merges, markPaid).
export const db = drizzle({ client: new Pool({ connectionString: process.env.DATABASE_URL! }), schema });
export type Db = typeof db;
export type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];
