import { NextRequest, NextResponse } from "next/server"

/**
 * API Proxy for OpenCode servers
 *
 * Routes all API calls through Next.js to eliminate CORS issues
 * on mobile/Tailscale. Proxies to http://127.0.0.1:${port}/${path}
 *
 * Architecture:
 * - Browser: fetch('/api/opencode/4056/session/list') [same-origin]
 * - Next.js: Proxy to http://127.0.0.1:4056/session/list [server-to-server]
 * - Response: Return to browser [same-origin]
 *
 * Route Priority:
 * Next.js 16 prioritizes static routes (/api/opencode/servers) over dynamic routes ([port])
 * automatically. No explicit reserved segment checking needed - requests to /api/opencode/servers
 * will match the static route first. This catch-all only handles numeric port patterns.
 *
 * Related:
 * - SSE Proxy: /api/sse/[port]/route.ts (handles SSE streams)
 * - ADR-013: Unified Same-Origin Architecture
 * - Static route: /api/opencode/servers/route.ts (server discovery)
 *
 * @example
 * // Client makes same-origin request
 * fetch('/api/opencode/4056/session/list')
 *
 * // Next.js proxies to
 * http://127.0.0.1:4056/session/list
 *
 * // Returns response to browser (same-origin)
 */

type RouteContext = {
	params: Promise<{
		port: string
		path?: string[]
	}>
}

/**
 * Reserved segments that should not be treated as port numbers
 * These have their own static route handlers (e.g., /api/opencode/servers/route.ts)
 */
const RESERVED_SEGMENTS = new Set(["servers"])

/**
 * Validate port number for security
 * - Must be numeric
 * - Must be in range 1024-65535 (user ports)
 * - Must not be a reserved route segment
 */
function validatePort(
	port: string,
): { valid: true; port: number } | { valid: false; error: string; reserved?: boolean } {
	// Check if this is a reserved route segment
	if (RESERVED_SEGMENTS.has(port)) {
		return { valid: false, error: "Reserved route segment", reserved: true }
	}

	if (!port || !/^\d+$/.test(port)) {
		return { valid: false, error: "Invalid port number" }
	}

	const portNum = parseInt(port, 10)

	if (portNum < 1024 || portNum > 65535) {
		return { valid: false, error: "Port out of valid range (1024-65535)" }
	}

	return { valid: true, port: portNum }
}

/**
 * Build target URL for OpenCode server
 *
 * @param port - Server port number
 * @param path - API path segments (e.g., ['session', 'list'])
 * @returns Full URL to proxy to
 *
 * @example
 * buildTargetUrl(4056, ['session', 'list'])
 * // => 'http://127.0.0.1:4056/session/list'
 */
function buildTargetUrl(port: number, path: string[] = []): string {
	const pathString = path.length > 0 ? `/${path.join("/")}` : ""
	return `http://127.0.0.1:${port}${pathString}`
}

/**
 * Hop-by-hop headers that should not be forwarded
 * See: https://www.rfc-editor.org/rfc/rfc2616#section-13.5.1
 */
const HOP_BY_HOP_HEADERS = new Set([
	"connection",
	"keep-alive",
	"proxy-authenticate",
	"proxy-authorization",
	"te",
	"trailer",
	"trailers",
	"transfer-encoding",
	"upgrade",
])

/**
 * Proxy request to OpenCode server
 *
 * @param request - Incoming Next.js request
 * @param port - OpenCode server port
 * @param path - API path segments
 * @returns Proxied response
 */
async function proxyRequest(
	request: NextRequest,
	port: number,
	path: string[] = [],
): Promise<NextResponse> {
	const targetUrl = buildTargetUrl(port, path)

	try {
		// Forward all headers except hop-by-hop headers
		// Also parse Connection header tokens per RFC 2616 Section 14.10
		// See: https://github.com/joelhooks/opencode-vibe/issues/23
		const denyHeaders = new Set(HOP_BY_HOP_HEADERS)
		const connectionHeader = request.headers.get("connection")
		if (connectionHeader) {
			for (const token of connectionHeader.split(",")) {
				const trimmed = token.trim().toLowerCase()
				if (trimmed) denyHeaders.add(trimmed)
			}
		}

		const headers = new Headers()
		for (const [key, value] of request.headers.entries()) {
			if (!denyHeaders.has(key)) {
				headers.set(key, value)
			}
		}

		// Read body as text for POST/PUT/PATCH
		// Using request.text() instead of request.body ReadableStream to avoid
		// bun/Next.js 16 compatibility issues with streaming request bodies
		// See: https://github.com/joelhooks/opencode-vibe/issues/20
		let body: string | undefined
		if (["POST", "PUT", "PATCH"].includes(request.method)) {
			body = await request.text()
		}

		// Proxy request to OpenCode server
		const response = await fetch(targetUrl, {
			method: request.method,
			headers,
			body,
			signal: AbortSignal.timeout(30_000),
		})

		// Handle 204 No Content - no body to read, but preserve headers
		// See: https://github.com/joelhooks/opencode-vibe/issues/20
		if (response.status === 204) {
			const response204 = new NextResponse(null, { status: 204 })
			for (const [key, value] of response.headers.entries()) {
				response204.headers.set(key, value)
			}
			return response204
		}

		// Handle non-2xx responses
		if (!response.ok) {
			return NextResponse.json(
				{
					error: `OpenCode server returned ${response.status}`,
					message: await response.text(),
				},
				{ status: response.status },
			)
		}

		// Return proxied response
		const responseBody = await response.text()
		const responseHeaders = new Headers()
		for (const [key, value] of response.headers.entries()) {
			responseHeaders.set(key, value)
		}
		if (!responseHeaders.has("content-type")) {
			responseHeaders.set("content-type", "application/json")
		}
		return new NextResponse(responseBody, {
			status: response.status,
			headers: responseHeaders,
		})
	} catch (error) {
		console.error(`[API Proxy] Failed to proxy to ${targetUrl}:`, error)
		return NextResponse.json(
			{
				error: "Failed to connect to OpenCode server",
				message: error instanceof Error ? error.message : "Unknown error",
				port,
				path,
			},
			{ status: 503 },
		)
	}
}

// Route handlers for all HTTP methods
export async function GET(request: NextRequest, context: RouteContext) {
	const { port, path } = await context.params

	const validation = validatePort(port)
	if (!validation.valid) {
		// If this is a reserved segment, return 404 so Next.js can try other routes
		// This shouldn't happen in production (static routes should match first)
		// but provides a fallback during development
		const status = validation.reserved ? 404 : 400
		return NextResponse.json({ error: validation.error }, { status })
	}

	return proxyRequest(request, validation.port, path)
}

export async function POST(request: NextRequest, context: RouteContext) {
	const { port, path } = await context.params

	const validation = validatePort(port)
	if (!validation.valid) {
		const status = validation.reserved ? 404 : 400
		return NextResponse.json({ error: validation.error }, { status })
	}

	return proxyRequest(request, validation.port, path)
}

export async function PUT(request: NextRequest, context: RouteContext) {
	const { port, path } = await context.params

	const validation = validatePort(port)
	if (!validation.valid) {
		const status = validation.reserved ? 404 : 400
		return NextResponse.json({ error: validation.error }, { status })
	}

	return proxyRequest(request, validation.port, path)
}

export async function DELETE(request: NextRequest, context: RouteContext) {
	const { port, path } = await context.params

	const validation = validatePort(port)
	if (!validation.valid) {
		const status = validation.reserved ? 404 : 400
		return NextResponse.json({ error: validation.error }, { status })
	}

	return proxyRequest(request, validation.port, path)
}

export async function PATCH(request: NextRequest, context: RouteContext) {
	const { port, path } = await context.params

	const validation = validatePort(port)
	if (!validation.valid) {
		const status = validation.reserved ? 404 : 400
		return NextResponse.json({ error: validation.error }, { status })
	}

	return proxyRequest(request, validation.port, path)
}

export async function OPTIONS(request: NextRequest, context: RouteContext) {
	const { port, path } = await context.params

	const validation = validatePort(port)
	if (!validation.valid) {
		const status = validation.reserved ? 404 : 400
		return NextResponse.json({ error: validation.error }, { status })
	}

	return proxyRequest(request, validation.port, path)
}
