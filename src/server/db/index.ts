import dns from "dns";
import https from "https";
import { neon, neonConfig } from "@neondatabase/serverless";
import { drizzle, type NeonHttpDatabase } from "drizzle-orm/neon-http";
import * as schema from "./schema";

if (typeof dns.setDefaultResultOrder === "function") {
  dns.setDefaultResultOrder("ipv4first");
}

const DNS_CACHE_TTL_MS = 5 * 60 * 1000;
const ipv4Cache = new Map<string, { address: string; expiresAt: number }>();
const fallbackResolver = new dns.Resolver();
fallbackResolver.setServers(["8.8.8.8", "1.1.1.1"]);

const neonHttpsAgent = new https.Agent({
  keepAlive: true,
  maxSockets: 20,
});

async function resolveHostIpv4(hostname: string): Promise<string> {
  const cached = ipv4Cache.get(hostname);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.address;
  }

  try {
    const res = await dns.promises.lookup(hostname, { family: 4 });
    if (res?.address) {
      ipv4Cache.set(hostname, {
        address: res.address,
        expiresAt: Date.now() + DNS_CACHE_TTL_MS,
      });
      return res.address;
    }
  } catch {
    // Fall back to public resolvers when OS DNS fails intermittently on Windows.
  }

  const addresses = await new Promise<string[]>((resolve, reject) => {
    fallbackResolver.resolve4(hostname, (err, addrs) => {
      if (err) reject(err);
      else resolve(addrs);
    });
  });

  if (!addresses || addresses.length === 0) {
    throw new Error(`Unable to resolve IPv4 address for ${hostname}`);
  }

  const address = addresses[0];
  ipv4Cache.set(hostname, {
    address,
    expiresAt: Date.now() + DNS_CACHE_TTL_MS,
  });
  return address;
}

const customIpv4Lookup: NonNullable<https.RequestOptions["lookup"]> = (
  hostname,
  options,
  callback
) => {
  const wantAll = typeof options === "object" && options !== null && Boolean(options.all);
  resolveHostIpv4(hostname)
    .then((address) => {
      if (wantAll) {
        (callback as (err: NodeJS.ErrnoException | null, addresses: dns.LookupAddress[]) => void)(
          null,
          [{ address, family: 4 }]
        );
      } else {
        (callback as (err: NodeJS.ErrnoException | null, address: string, family: number) => void)(
          null,
          address,
          4
        );
      }
    })
    .catch((err: NodeJS.ErrnoException) => {
      ipv4Cache.delete(hostname);
      if (wantAll) {
        (callback as (err: NodeJS.ErrnoException | null, addresses: dns.LookupAddress[]) => void)(
          err,
          []
        );
      } else {
        (callback as (err: NodeJS.ErrnoException | null, address: string, family: number) => void)(
          err,
          "",
          4
        );
      }
    });
};

function normalizeHeaders(headersInit?: HeadersInit): Record<string, string> {
  const result: Record<string, string> = {};
  if (!headersInit) return result;
  if (headersInit instanceof Headers) {
    headersInit.forEach((value, key) => {
      result[key] = value;
    });
  } else if (Array.isArray(headersInit)) {
    for (const [key, value] of headersInit) {
      result[key] = value;
    }
  } else {
    for (const [key, value] of Object.entries(headersInit)) {
      if (value !== undefined) result[key] = String(value);
    }
  }
  return result;
}

const neonResilientFetch: typeof fetch = async (input, init) => {
  const urlString =
    typeof input === "string"
      ? input
      : input instanceof URL
        ? input.toString()
        : input.url;
  const parsedUrl = new URL(urlString);
  const headers = normalizeHeaders(init?.headers);
  const method = (init?.method ?? "GET").toUpperCase();
  const body =
    typeof init?.body === "string" || Buffer.isBuffer(init?.body)
      ? init.body
      : init?.body != null
        ? String(init.body)
        : undefined;

  if (body !== undefined && !headers["content-length"] && !headers["Content-Length"]) {
    headers["Content-Length"] = String(Buffer.byteLength(body));
  }

  return await new Promise<Response>((resolve, reject) => {
    const req = https.request(
      {
        protocol: parsedUrl.protocol,
        hostname: parsedUrl.hostname,
        port: parsedUrl.port ? Number(parsedUrl.port) : 443,
        path: `${parsedUrl.pathname}${parsedUrl.search}`,
        method,
        headers,
        agent: neonHttpsAgent,
        servername: parsedUrl.hostname,
        lookup: customIpv4Lookup,
        timeout: 15000,
      },
      (res) => {
        const chunks: Buffer[] = [];
        res.on("data", (chunk: Buffer | string) => {
          chunks.push(typeof chunk === "string" ? Buffer.from(chunk) : chunk);
        });
        res.on("end", () => {
          const responseHeaders = new Headers();
          for (const [key, value] of Object.entries(res.headers)) {
            if (Array.isArray(value)) {
              for (const v of value) responseHeaders.append(key, v);
            } else if (value !== undefined) {
              responseHeaders.set(key, value);
            }
          }
          resolve(
            new Response(Buffer.concat(chunks), {
              status: res.statusCode ?? 500,
              statusText: res.statusMessage ?? "",
              headers: responseHeaders,
            })
          );
        });
      }
    );

    req.on("timeout", () => {
      req.destroy(new Error(`Neon HTTP request timed out for ${parsedUrl.hostname}`));
    });
    req.on("error", reject);

    if (init?.signal) {
      if (init.signal.aborted) {
        req.destroy(new Error("Request aborted"));
        return;
      }
      init.signal.addEventListener("abort", () => req.destroy(new Error("Request aborted")), {
        once: true,
      });
    }

    if (body !== undefined) {
      req.write(body);
    }
    req.end();
  });
};

neonConfig.fetchFunction = neonResilientFetch;

let cachedDb: NeonHttpDatabase<typeof schema> | null = null;

export function isDatabaseConfigured(): boolean {
  return Boolean(process.env.DATABASE_URL && process.env.DATABASE_URL.trim().length > 0);
}

export function getDb(): NeonHttpDatabase<typeof schema> {
  const url = process.env.DATABASE_URL;
  if (!url || url.trim().length === 0) {
    throw new Error(
      "DATABASE_URL is not configured. Set your Neon PostgreSQL connection string in .env.local."
    );
  }
  if (!cachedDb) {
    const sql = neon(url);
    cachedDb = drizzle(sql, { schema });
  }
  return cachedDb;
}

export type Database = NeonHttpDatabase<typeof schema>;
export { schema };
