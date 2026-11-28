import { NextResponse } from "next/server";
import { buildOpenApiSpec } from "@/server/openapi/spec";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const spec = buildOpenApiSpec(url.origin);
  return NextResponse.json(spec);
}
