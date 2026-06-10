import { describe, it, expect, vi, beforeEach, afterEach } from "vitest"
import { GET, POST, PUT, DELETE, PATCH, OPTIONS } from "./route"
import { NextRequest } from "next/server"

describe("API Proxy Route /api/opencode/[port]/[[...path]]", () => {
	let originalFetch: typeof global.fetch

	beforeEach(() => {
		originalFetch = global.fetch
	})

	afterEach(() => {
		global.fetch = originalFetch
		vi.restoreAllMocks()
	})

	describe("Port Validation", () => {
		it("rejects non-numeric port with 400", async () => {
			const request = new NextRequest("http://localhost:3000/api/opencode/invalid")
			const params = Promise.resolve({ port: "invalid" })

			const response = await GET(request, { params })

			expect(response.status).toBe(400)
			const body = await response.json()
			expect(body.error).toBe("Invalid port number")
		})

		it("rejects port below 1024 with 400", async () => {
			const request = new NextRequest("http://localhost:3000/api/opencode/80")
			const params = Promise.resolve({ port: "80" })

			const response = await GET(request, { params })

			expect(response.status).toBe(400)
			const body = await response.json()
			expect(body.error).toBe("Port out of valid range (1024-65535)")
		})

		it("rejects port above 65535 with 400", async () => {
			const request = new NextRequest("http://localhost:3000/api/opencode/70000")
			const params = Promise.resolve({ port: "70000" })

			const response = await GET(request, { params })

			expect(response.status).toBe(400)
			const body = await response.json()
			expect(body.error).toBe("Port out of valid range (1024-65535)")
		})

		it("rejects empty port with 400", async () => {
			const request = new NextRequest("http://localhost:3000/api/opencode/")
			const params = Promise.resolve({ port: "" })

			const response = await GET(request, { params })

			expect(response.status).toBe(400)
			const body = await response.json()
			expect(body.error).toBe("Invalid port number")
		})

		it("accepts valid port at lower boundary (1024)", async () => {
			global.fetch = vi.fn().mockResolvedValue({
				ok: true,
				status: 200,
				headers: new Headers({ "content-type": "application/json" }),
				text: vi.fn().mockResolvedValue("{}"),
			}) as unknown as typeof fetch

			const request = new NextRequest("http://localhost:3000/api/opencode/1024")
			const params = Promise.resolve({ port: "1024" })

			const response = await GET(request, { params })

			expect(response.status).toBe(200)
			expect(global.fetch).toHaveBeenCalledWith("http://127.0.0.1:1024", expect.any(Object))
		})

		it("accepts valid port at upper boundary (65535)", async () => {
			global.fetch = vi.fn().mockResolvedValue({
				ok: true,
				status: 200,
				headers: new Headers({ "content-type": "application/json" }),
				text: vi.fn().mockResolvedValue("{}"),
			}) as unknown as typeof fetch

			const request = new NextRequest("http://localhost:3000/api/opencode/65535")
			const params = Promise.resolve({ port: "65535" })

			const response = await GET(request, { params })

			expect(response.status).toBe(200)
			expect(global.fetch).toHaveBeenCalledWith("http://127.0.0.1:65535", expect.any(Object))
		})
	})

	describe("Path Construction", () => {
		it("proxies to root path when no path segments", async () => {
			global.fetch = vi.fn().mockResolvedValue({
				ok: true,
				status: 200,
				headers: new Headers({ "content-type": "application/json" }),
				text: vi.fn().mockResolvedValue("{}"),
			}) as unknown as typeof fetch

			const request = new NextRequest("http://localhost:3000/api/opencode/4056")
			const params = Promise.resolve({ port: "4056", path: undefined })

			await GET(request, { params })

			expect(global.fetch).toHaveBeenCalledWith("http://127.0.0.1:4056", expect.any(Object))
		})

		it("proxies to single path segment", async () => {
			global.fetch = vi.fn().mockResolvedValue({
				ok: true,
				status: 200,
				headers: new Headers({ "content-type": "application/json" }),
				text: vi.fn().mockResolvedValue("{}"),
			}) as unknown as typeof fetch

			const request = new NextRequest("http://localhost:3000/api/opencode/4056/sessions")
			const params = Promise.resolve({ port: "4056", path: ["sessions"] })

			await GET(request, { params })

			expect(global.fetch).toHaveBeenCalledWith(
				"http://127.0.0.1:4056/sessions",
				expect.any(Object),
			)
		})

		it("proxies to nested path segments", async () => {
			global.fetch = vi.fn().mockResolvedValue({
				ok: true,
				status: 200,
				headers: new Headers({ "content-type": "application/json" }),
				text: vi.fn().mockResolvedValue("{}"),
			}) as unknown as typeof fetch

			const request = new NextRequest(
				"http://localhost:3000/api/opencode/4056/session/123/messages",
			)
			const params = Promise.resolve({ port: "4056", path: ["session", "123", "messages"] })

			await GET(request, { params })

			expect(global.fetch).toHaveBeenCalledWith(
				"http://127.0.0.1:4056/session/123/messages",
				expect.any(Object),
			)
		})

		it("proxies deeply nested paths", async () => {
			global.fetch = vi.fn().mockResolvedValue({
				ok: true,
				status: 200,
				headers: new Headers({ "content-type": "application/json" }),
				text: vi.fn().mockResolvedValue("{}"),
			}) as unknown as typeof fetch

			const request = new NextRequest("http://localhost:3000/api/opencode/4056/a/b/c/d/e")
			const params = Promise.resolve({ port: "4056", path: ["a", "b", "c", "d", "e"] })

			await GET(request, { params })

			expect(global.fetch).toHaveBeenCalledWith(
				"http://127.0.0.1:4056/a/b/c/d/e",
				expect.any(Object),
			)
		})
	})

	describe("Header Forwarding", () => {
		it("forwards x-opencode-directory header", async () => {
			const mockFetch = vi.fn().mockResolvedValue({
				ok: true,
				status: 200,
				headers: new Headers({ "content-type": "application/json" }),
				text: vi.fn().mockResolvedValue("{}"),
			})
			global.fetch = mockFetch as unknown as typeof fetch

			const request = new NextRequest("http://localhost:3000/api/opencode/4056/sessions", {
				headers: {
					"x-opencode-directory": "/path/to/project",
				},
			})
			const params = Promise.resolve({ port: "4056", path: ["sessions"] })

			await GET(request, { params })

			const fetchOptions = mockFetch.mock.calls[0]?.[1] as { headers: Headers }
			expect(fetchOptions.headers.get("x-opencode-directory")).toBe("/path/to/project")
		})

		it("forwards content-type header", async () => {
			const mockFetch = vi.fn().mockResolvedValue({
				ok: true,
				status: 200,
				headers: new Headers({ "content-type": "application/json" }),
				text: vi.fn().mockResolvedValue("{}"),
			})
			global.fetch = mockFetch as unknown as typeof fetch

			const request = new NextRequest("http://localhost:3000/api/opencode/4056/sessions", {
				headers: {
					"content-type": "application/json",
				},
			})
			const params = Promise.resolve({ port: "4056", path: ["sessions"] })

			await GET(request, { params })

			const fetchOptions = mockFetch.mock.calls[0]?.[1] as { headers: Headers }
			expect(fetchOptions.headers.get("content-type")).toBe("application/json")
		})

		it("does not break when headers are missing", async () => {
			const mockFetch = vi.fn().mockResolvedValue({
				ok: true,
				status: 200,
				headers: new Headers({ "content-type": "application/json" }),
				text: vi.fn().mockResolvedValue("{}"),
			})
			global.fetch = mockFetch as unknown as typeof fetch

			const request = new NextRequest("http://localhost:3000/api/opencode/4056/sessions")
			const params = Promise.resolve({ port: "4056", path: ["sessions"] })

			await GET(request, { params })

			const fetchOptions = mockFetch.mock.calls[0]?.[1] as { headers: Headers }
			expect(fetchOptions.headers.get("x-opencode-directory")).toBeNull()
		})

		it("forwards ALL request headers (not just x-opencode-directory and content-type)", async () => {
			const mockFetch = vi.fn().mockResolvedValue({
				ok: true,
				status: 200,
				headers: new Headers({ "content-type": "application/json" }),
				text: vi.fn().mockResolvedValue("{}"),
			})
			global.fetch = mockFetch as unknown as typeof fetch

			const request = new NextRequest("http://localhost:3000/api/opencode/4056/sessions", {
				headers: {
					"x-opencode-directory": "/path/to/project",
					"content-type": "application/json",
					authorization: "Bearer token123",
					"x-custom-header": "custom-value",
					accept: "application/json",
				},
			})
			const params = Promise.resolve({ port: "4056", path: ["sessions"] })

			await GET(request, { params })

			const fetchOptions = mockFetch.mock.calls[0]?.[1] as { headers: Headers }
			expect(fetchOptions.headers.get("x-opencode-directory")).toBe("/path/to/project")
			expect(fetchOptions.headers.get("content-type")).toBe("application/json")
			expect(fetchOptions.headers.get("authorization")).toBe("Bearer token123")
			expect(fetchOptions.headers.get("x-custom-header")).toBe("custom-value")
			expect(fetchOptions.headers.get("accept")).toBe("application/json")
		})

		it("filters out hop-by-hop headers per RFC 2616", async () => {
			const mockFetch = vi.fn().mockResolvedValue({
				ok: true,
				status: 200,
				headers: new Headers({ "content-type": "application/json" }),
				text: vi.fn().mockResolvedValue("{}"),
			})
			global.fetch = mockFetch as unknown as typeof fetch

			const request = new NextRequest("http://localhost:3000/api/opencode/4056/sessions", {
				headers: {
					"x-opencode-directory": "/path/to/project",
					"content-type": "application/json",
					connection: "keep-alive",
					"keep-alive": "timeout=5",
					"transfer-encoding": "chunked",
					te: "trailers",
					trailer: "X-End-Message",
					upgrade: "websocket",
				},
			})
			const params = Promise.resolve({ port: "4056", path: ["sessions"] })

			await GET(request, { params })

			const fetchOptions = mockFetch.mock.calls[0]?.[1] as { headers: Headers }
			// Non-hop-by-hop headers should be forwarded
			expect(fetchOptions.headers.get("x-opencode-directory")).toBe("/path/to/project")
			expect(fetchOptions.headers.get("content-type")).toBe("application/json")
			// Hop-by-hop headers should be filtered out
			expect(fetchOptions.headers.get("connection")).toBeNull()
			expect(fetchOptions.headers.get("keep-alive")).toBeNull()
			expect(fetchOptions.headers.get("transfer-encoding")).toBeNull()
			expect(fetchOptions.headers.get("te")).toBeNull()
			expect(fetchOptions.headers.get("trailer")).toBeNull()
			expect(fetchOptions.headers.get("upgrade")).toBeNull()
		})

		it("filters out headers listed in Connection header tokens", async () => {
			const mockFetch = vi.fn().mockResolvedValue({
				ok: true,
				status: 200,
				headers: new Headers({ "content-type": "application/json" }),
				text: vi.fn().mockResolvedValue("{}"),
			})
			global.fetch = mockFetch as unknown as typeof fetch

			const request = new NextRequest("http://localhost:3000/api/opencode/4056/sessions", {
				headers: {
					"x-opencode-directory": "/path/to/project",
					"content-type": "application/json",
					connection: "X-Custom-Auth, X-Request-Id",
					"x-custom-auth": "secret-token",
					"x-request-id": "req-123",
				},
			})
			const params = Promise.resolve({ port: "4056", path: ["sessions"] })

			await GET(request, { params })

			const fetchOptions = mockFetch.mock.calls[0]?.[1] as { headers: Headers }
			expect(fetchOptions.headers.get("x-opencode-directory")).toBe("/path/to/project")
			expect(fetchOptions.headers.get("content-type")).toBe("application/json")
			expect(fetchOptions.headers.get("connection")).toBeNull()
			expect(fetchOptions.headers.get("x-custom-auth")).toBeNull()
			expect(fetchOptions.headers.get("x-request-id")).toBeNull()
		})

		it("handles empty Connection header gracefully", async () => {
			const mockFetch = vi.fn().mockResolvedValue({
				ok: true,
				status: 200,
				headers: new Headers({ "content-type": "application/json" }),
				text: vi.fn().mockResolvedValue("{}"),
			})
			global.fetch = mockFetch as unknown as typeof fetch

			const request = new NextRequest("http://localhost:3000/api/opencode/4056/sessions", {
				headers: {
					"x-opencode-directory": "/path/to/project",
					connection: "",
				},
			})
			const params = Promise.resolve({ port: "4056", path: ["sessions"] })

			await GET(request, { params })

			const fetchOptions = mockFetch.mock.calls[0]?.[1] as { headers: Headers }
			expect(fetchOptions.headers.get("x-opencode-directory")).toBe("/path/to/project")
		})
	})

	describe("HTTP Methods", () => {
		it("handles GET requests", async () => {
			global.fetch = vi.fn().mockResolvedValue({
				ok: true,
				status: 200,
				headers: new Headers({ "content-type": "application/json" }),
				text: vi.fn().mockResolvedValue('{"data": "test"}'),
			}) as unknown as typeof fetch

			const request = new NextRequest("http://localhost:3000/api/opencode/4056/sessions")
			const params = Promise.resolve({ port: "4056", path: ["sessions"] })

			const response = await GET(request, { params })

			expect(response.status).toBe(200)
			expect(global.fetch).toHaveBeenCalledWith(
				"http://127.0.0.1:4056/sessions",
				expect.objectContaining({ method: "GET" }),
			)
		})

		it("GET returns 400 for invalid port", async () => {
			const request = new NextRequest("http://localhost:3000/api/opencode/abc")
			const params = Promise.resolve({ port: "abc" })

			const response = await GET(request, { params })

			expect(response.status).toBe(400)
		})

		it("GET returns 404 for reserved segment", async () => {
			const request = new NextRequest("http://localhost:3000/api/opencode/servers")
			const params = Promise.resolve({ port: "servers" })

			const response = await GET(request, { params })

			expect(response.status).toBe(404)
		})

		it("handles POST requests with body", async () => {
			const mockFetch = vi.fn().mockResolvedValue({
				ok: true,
				status: 201,
				headers: new Headers({ "content-type": "application/json" }),
				text: vi.fn().mockResolvedValue('{"id": "123"}'),
			})
			global.fetch = mockFetch as unknown as typeof fetch

			const requestBody = JSON.stringify({ name: "Test Session" })
			const request = new NextRequest("http://localhost:3000/api/opencode/4056/sessions", {
				method: "POST",
				body: requestBody,
				headers: {
					"content-type": "application/json",
				},
			})
			const params = Promise.resolve({ port: "4056", path: ["sessions"] })

			const response = await POST(request, { params })

			expect(response.status).toBe(201)
			const fetchOptions = mockFetch.mock.calls[0]?.[1] as {
				method: string
				body: unknown
			}
			expect(fetchOptions.method).toBe("POST")
			expect(fetchOptions.body).toBeDefined()
		})

		it("POST returns 400 for invalid port", async () => {
			const request = new NextRequest("http://localhost:3000/api/opencode/abc", {
				method: "POST",
				body: "{}",
			})
			const params = Promise.resolve({ port: "abc" })

			const response = await POST(request, { params })

			expect(response.status).toBe(400)
		})

		it("POST returns 404 for reserved segment", async () => {
			const request = new NextRequest("http://localhost:3000/api/opencode/servers", {
				method: "POST",
				body: "{}",
			})
			const params = Promise.resolve({ port: "servers" })

			const response = await POST(request, { params })

			expect(response.status).toBe(404)
		})

		it("handles PUT requests with body", async () => {
			const mockFetch = vi.fn().mockResolvedValue({
				ok: true,
				status: 200,
				headers: new Headers({ "content-type": "application/json" }),
				text: vi.fn().mockResolvedValue('{"updated": true}'),
			})
			global.fetch = mockFetch as unknown as typeof fetch

			const requestBody = JSON.stringify({ name: "Updated Session" })
			const request = new NextRequest("http://localhost:3000/api/opencode/4056/sessions/123", {
				method: "PUT",
				body: requestBody,
				headers: {
					"content-type": "application/json",
				},
			})
			const params = Promise.resolve({ port: "4056", path: ["sessions", "123"] })

			const response = await PUT(request, { params })

			expect(response.status).toBe(200)
			const fetchOptions = mockFetch.mock.calls[0]?.[1] as {
				method: string
				body: unknown
			}
			expect(fetchOptions.method).toBe("PUT")
			expect(fetchOptions.body).toBeDefined()
		})

		it("PUT returns 400 for invalid port", async () => {
			const request = new NextRequest("http://localhost:3000/api/opencode/abc", {
				method: "PUT",
				body: "{}",
			})
			const params = Promise.resolve({ port: "abc" })

			const response = await PUT(request, { params })

			expect(response.status).toBe(400)
		})

		it("PUT returns 404 for reserved segment", async () => {
			const request = new NextRequest("http://localhost:3000/api/opencode/servers", {
				method: "PUT",
				body: "{}",
			})
			const params = Promise.resolve({ port: "servers" })

			const response = await PUT(request, { params })

			expect(response.status).toBe(404)
		})

		it("handles PATCH requests with body", async () => {
			const mockFetch = vi.fn().mockResolvedValue({
				ok: true,
				status: 200,
				headers: new Headers({ "content-type": "application/json" }),
				text: vi.fn().mockResolvedValue('{"patched": true}'),
			})
			global.fetch = mockFetch as unknown as typeof fetch

			const requestBody = JSON.stringify({ status: "active" })
			const request = new NextRequest("http://localhost:3000/api/opencode/4056/sessions/123", {
				method: "PATCH",
				body: requestBody,
				headers: {
					"content-type": "application/json",
				},
			})
			const params = Promise.resolve({ port: "4056", path: ["sessions", "123"] })

			const response = await PATCH(request, { params })

			expect(response.status).toBe(200)
			const fetchOptions = mockFetch.mock.calls[0]?.[1] as {
				method: string
				body: unknown
			}
			expect(fetchOptions.method).toBe("PATCH")
			expect(fetchOptions.body).toBeDefined()
		})

		it("PATCH returns 400 for invalid port", async () => {
			const request = new NextRequest("http://localhost:3000/api/opencode/abc", {
				method: "PATCH",
				body: "{}",
			})
			const params = Promise.resolve({ port: "abc" })

			const response = await PATCH(request, { params })

			expect(response.status).toBe(400)
		})

		it("PATCH returns 404 for reserved segment", async () => {
			const request = new NextRequest("http://localhost:3000/api/opencode/servers", {
				method: "PATCH",
				body: "{}",
			})
			const params = Promise.resolve({ port: "servers" })

			const response = await PATCH(request, { params })

			expect(response.status).toBe(404)
		})

		it("handles DELETE requests", async () => {
			const mockFetch = vi.fn().mockResolvedValue({
				ok: true,
				status: 204,
				headers: new Headers(),
				text: vi.fn().mockResolvedValue(""),
			})
			global.fetch = mockFetch as unknown as typeof fetch

			const request = new NextRequest("http://localhost:3000/api/opencode/4056/sessions/123", {
				method: "DELETE",
			})
			const params = Promise.resolve({ port: "4056", path: ["sessions", "123"] })

			const response = await DELETE(request, { params })

			expect(response.status).toBe(204)
			const fetchOptions = mockFetch.mock.calls[0]?.[1] as { method: string; body: unknown }
			expect(fetchOptions.method).toBe("DELETE")
		})

		it("DELETE returns 400 for invalid port", async () => {
			const request = new NextRequest("http://localhost:3000/api/opencode/abc", {
				method: "DELETE",
			})
			const params = Promise.resolve({ port: "abc" })

			const response = await DELETE(request, { params })

			expect(response.status).toBe(400)
		})

		it("DELETE returns 404 for reserved segment", async () => {
			const request = new NextRequest("http://localhost:3000/api/opencode/servers", {
				method: "DELETE",
			})
			const params = Promise.resolve({ port: "servers" })

			const response = await DELETE(request, { params })

			expect(response.status).toBe(404)
		})

		it("handles OPTIONS requests", async () => {
			const mockFetch = vi.fn().mockResolvedValue({
				ok: true,
				status: 200,
				headers: new Headers({ "content-type": "application/json" }),
				text: vi.fn().mockResolvedValue(""),
			})
			global.fetch = mockFetch as unknown as typeof fetch

			const request = new NextRequest("http://localhost:3000/api/opencode/4056/sessions", {
				method: "OPTIONS",
			})
			const params = Promise.resolve({ port: "4056", path: ["sessions"] })

			const response = await OPTIONS(request, { params })

			expect(response.status).toBe(200)
			const fetchOptions = mockFetch.mock.calls[0]?.[1] as { method: string }
			expect(fetchOptions.method).toBe("OPTIONS")
		})

		it("OPTIONS returns 400 for invalid port", async () => {
			const request = new NextRequest("http://localhost:3000/api/opencode/abc", {
				method: "OPTIONS",
			})
			const params = Promise.resolve({ port: "abc" })

			const response = await OPTIONS(request, { params })

			expect(response.status).toBe(400)
		})

		it("OPTIONS returns 404 for reserved segment", async () => {
			const request = new NextRequest("http://localhost:3000/api/opencode/servers", {
				method: "OPTIONS",
			})
			const params = Promise.resolve({ port: "servers" })

			const response = await OPTIONS(request, { params })

			expect(response.status).toBe(404)
		})
	})

	describe("Error Handling", () => {
		it("returns 503 when server is unreachable", async () => {
			global.fetch = vi.fn().mockRejectedValue(new Error("ECONNREFUSED")) as unknown as typeof fetch

			const request = new NextRequest("http://localhost:3000/api/opencode/4056/sessions")
			const params = Promise.resolve({ port: "4056", path: ["sessions"] })

			const response = await GET(request, { params })

			expect(response.status).toBe(503)
			const body = await response.json()
			expect(body.error).toBe("Failed to connect to OpenCode server")
			expect(body.message).toBe("ECONNREFUSED")
			expect(body.port).toBe(4056)
			expect(body.path).toEqual(["sessions"])
		})

		it("returns 503 for network timeout", async () => {
			global.fetch = vi.fn().mockRejectedValue(new Error("Timeout")) as unknown as typeof fetch

			const request = new NextRequest("http://localhost:3000/api/opencode/4056/sessions")
			const params = Promise.resolve({ port: "4056", path: ["sessions"] })

			const response = await GET(request, { params })

			expect(response.status).toBe(503)
			const body = await response.json()
			expect(body.error).toBe("Failed to connect to OpenCode server")
			expect(body.message).toBe("Timeout")
		})

		it("passes through 404 from upstream server", async () => {
			global.fetch = vi.fn().mockResolvedValue({
				ok: false,
				status: 404,
				text: vi.fn().mockResolvedValue("Not Found"),
			}) as unknown as typeof fetch

			const request = new NextRequest("http://localhost:3000/api/opencode/4056/sessions/999")
			const params = Promise.resolve({ port: "4056", path: ["sessions", "999"] })

			const response = await GET(request, { params })

			expect(response.status).toBe(404)
			const body = await response.json()
			expect(body.error).toBe("OpenCode server returned 404")
			expect(body.message).toBe("Not Found")
		})

		it("passes through 500 from upstream server", async () => {
			global.fetch = vi.fn().mockResolvedValue({
				ok: false,
				status: 500,
				text: vi.fn().mockResolvedValue("Internal Server Error"),
			}) as unknown as typeof fetch

			const request = new NextRequest("http://localhost:3000/api/opencode/4056/sessions")
			const params = Promise.resolve({ port: "4056", path: ["sessions"] })

			const response = await GET(request, { params })

			expect(response.status).toBe(500)
			const body = await response.json()
			expect(body.error).toBe("OpenCode server returned 500")
			expect(body.message).toBe("Internal Server Error")
		})

		it("passes through 401 from upstream server", async () => {
			global.fetch = vi.fn().mockResolvedValue({
				ok: false,
				status: 401,
				text: vi.fn().mockResolvedValue("Unauthorized"),
			}) as unknown as typeof fetch

			const request = new NextRequest("http://localhost:3000/api/opencode/4056/sessions")
			const params = Promise.resolve({ port: "4056", path: ["sessions"] })

			const response = await GET(request, { params })

			expect(response.status).toBe(401)
			const body = await response.json()
			expect(body.error).toBe("OpenCode server returned 401")
			expect(body.message).toBe("Unauthorized")
		})

		it("handles non-Error exceptions", async () => {
			global.fetch = vi.fn().mockRejectedValue("String error") as unknown as typeof fetch

			const request = new NextRequest("http://localhost:3000/api/opencode/4056/sessions")
			const params = Promise.resolve({ port: "4056", path: ["sessions"] })

			const response = await GET(request, { params })

			expect(response.status).toBe(503)
			const body = await response.json()
			expect(body.error).toBe("Failed to connect to OpenCode server")
			expect(body.message).toBe("Unknown error")
		})
	})

	describe("Response Handling", () => {
		it("returns JSON response with correct content-type", async () => {
			global.fetch = vi.fn().mockResolvedValue({
				ok: true,
				status: 200,
				headers: new Headers({ "content-type": "application/json" }),
				text: vi.fn().mockResolvedValue('{"data": "test"}'),
			}) as unknown as typeof fetch

			const request = new NextRequest("http://localhost:3000/api/opencode/4056/sessions")
			const params = Promise.resolve({ port: "4056", path: ["sessions"] })

			const response = await GET(request, { params })

			expect(response.status).toBe(200)
			expect(response.headers.get("Content-Type")).toBe("application/json")
			const body = await response.text()
			expect(body).toBe('{"data": "test"}')
		})

		it("preserves upstream content-type", async () => {
			global.fetch = vi.fn().mockResolvedValue({
				ok: true,
				status: 200,
				headers: new Headers({ "content-type": "text/plain" }),
				text: vi.fn().mockResolvedValue("Plain text response"),
			}) as unknown as typeof fetch

			const request = new NextRequest("http://localhost:3000/api/opencode/4056/sessions")
			const params = Promise.resolve({ port: "4056", path: ["sessions"] })

			const response = await GET(request, { params })

			expect(response.status).toBe(200)
			expect(response.headers.get("Content-Type")).toBe("text/plain")
		})

		it("defaults to application/json when no content-type header", async () => {
			global.fetch = vi.fn().mockResolvedValue({
				ok: true,
				status: 200,
				headers: new Headers(),
				text: vi.fn().mockResolvedValue('{"data": "test"}'),
			}) as unknown as typeof fetch

			const request = new NextRequest("http://localhost:3000/api/opencode/4056/sessions")
			const params = Promise.resolve({ port: "4056", path: ["sessions"] })

			const response = await GET(request, { params })

			expect(response.status).toBe(200)
			expect(response.headers.get("Content-Type")).toBe("application/json")
		})

		it("returns empty response for 204 No Content without calling text()", async () => {
			const mockText = vi.fn().mockImplementation(() => {
				throw new Error("text() should not be called for 204 responses")
			})
			global.fetch = vi.fn().mockResolvedValue({
				ok: true,
				status: 204,
				headers: new Headers({ etag: '"abc123"', "cache-control": "no-cache" }),
				text: mockText,
			}) as unknown as typeof fetch

			const request = new NextRequest("http://localhost:3000/api/opencode/4056/sessions/123", {
				method: "DELETE",
			})
			const params = Promise.resolve({ port: "4056", path: ["sessions", "123"] })

			const response = await DELETE(request, { params })

			expect(response.status).toBe(204)
			expect(response.headers.get("etag")).toBe('"abc123"')
			expect(response.headers.get("cache-control")).toBe("no-cache")
			expect(mockText).not.toHaveBeenCalled()
			const body = await response.text()
			expect(body).toBe("")
		})

		it("handles large response bodies", async () => {
			const largeBody = JSON.stringify({ data: "x".repeat(10000) })
			global.fetch = vi.fn().mockResolvedValue({
				ok: true,
				status: 200,
				headers: new Headers({ "content-type": "application/json" }),
				text: vi.fn().mockResolvedValue(largeBody),
			}) as unknown as typeof fetch

			const request = new NextRequest("http://localhost:3000/api/opencode/4056/sessions")
			const params = Promise.resolve({ port: "4056", path: ["sessions"] })

			const response = await GET(request, { params })

			expect(response.status).toBe(200)
			const body = await response.text()
			expect(body.length).toBe(largeBody.length)
		})
	})

	describe("Integration Scenarios", () => {
		it("handles full request lifecycle for session creation", async () => {
			const mockFetch = vi.fn().mockResolvedValue({
				ok: true,
				status: 201,
				headers: new Headers({ "content-type": "application/json" }),
				text: vi.fn().mockResolvedValue('{"id": "sess-123", "created": true}'),
			})
			global.fetch = mockFetch as unknown as typeof fetch

			const requestBody = JSON.stringify({ directory: "/path/to/project" })
			const request = new NextRequest("http://localhost:3000/api/opencode/4056/session/create", {
				method: "POST",
				body: requestBody,
				headers: {
					"content-type": "application/json",
					"x-opencode-directory": "/path/to/project",
				},
			})
			const params = Promise.resolve({ port: "4056", path: ["session", "create"] })

			const response = await POST(request, { params })

			expect(response.status).toBe(201)
			const body = await response.json()
			expect(body).toEqual({ id: "sess-123", created: true })

			// Verify correct proxying
			expect(global.fetch).toHaveBeenCalledWith(
				"http://127.0.0.1:4056/session/create",
				expect.objectContaining({
					method: "POST",
				}),
			)

			const fetchOptions = mockFetch.mock.calls[0]?.[1] as { headers: Headers }
			expect(fetchOptions.headers.get("x-opencode-directory")).toBe("/path/to/project")
			expect(fetchOptions.headers.get("content-type")).toBe("application/json")
		})

		it("handles message retrieval with path parameters", async () => {
			global.fetch = vi.fn().mockResolvedValue({
				ok: true,
				status: 200,
				headers: new Headers({ "content-type": "application/json" }),
				text: vi.fn().mockResolvedValue('{"messages": []}'),
			}) as unknown as typeof fetch

			const request = new NextRequest(
				"http://localhost:3000/api/opencode/4056/session/sess-123/messages",
			)
			const params = Promise.resolve({ port: "4056", path: ["session", "sess-123", "messages"] })

			const response = await GET(request, { params })

			expect(response.status).toBe(200)
			expect(global.fetch).toHaveBeenCalledWith(
				"http://127.0.0.1:4056/session/sess-123/messages",
				expect.any(Object),
			)
		})
	})
})
