import { describe, it, expect, vi, beforeEach, afterEach } from "vitest"
import { NextRequest } from "next/server"
import { POST } from "./route"

vi.mock("fs/promises", () => ({
	realpath: vi.fn((p: string) => Promise.resolve(p)),
	stat: vi.fn(() => Promise.resolve({ isDirectory: () => true })),
}))

vi.mock("child_process", () => ({
	spawn: vi.fn(() => ({
		pid: 12345,
		unref: vi.fn(),
	})),
	exec: vi.fn((_cmd: string, cb: (err: null, stdout: string) => void) => {
		cb(null, "12345\n")
		return {}
	}),
}))

describe("Spawn Server Route", () => {
	let originalFetch: typeof global.fetch

	beforeEach(() => {
		originalFetch = global.fetch
		vi.clearAllMocks()
	})

	afterEach(() => {
		global.fetch = originalFetch
		vi.restoreAllMocks()
	})

	describe("Directory Validation", () => {
		it("rejects empty directory", async () => {
			const request = new NextRequest("http://localhost:3000/api/opencode/servers/spawn", {
				method: "POST",
				body: JSON.stringify({ directory: "" }),
			})

			const response = await POST(request)
			const data = await response.json()

			expect(response.status).toBe(400)
			expect(data.error).toBe("directory is required")
		})

		it("rejects missing directory field", async () => {
			const request = new NextRequest("http://localhost:3000/api/opencode/servers/spawn", {
				method: "POST",
				body: JSON.stringify({}),
			})

			const response = await POST(request)
			const data = await response.json()

			expect(response.status).toBe(400)
			expect(data.error).toBe("directory is required")
		})

		it("rejects null directory", async () => {
			const request = new NextRequest("http://localhost:3000/api/opencode/servers/spawn", {
				method: "POST",
				body: JSON.stringify({ directory: null }),
			})

			const response = await POST(request)
			const data = await response.json()

			expect(response.status).toBe(400)
			expect(data.error).toBe("directory is required")
		})

		it("rejects /etc directory", async () => {
			const request = new NextRequest("http://localhost:3000/api/opencode/servers/spawn", {
				method: "POST",
				body: JSON.stringify({ directory: "/etc" }),
			})

			const response = await POST(request)
			const data = await response.json()

			expect(response.status).toBe(400)
			expect(data.error).toContain("Cannot spawn server in system directory")
		})

		it("rejects nested /etc/shadow", async () => {
			const request = new NextRequest("http://localhost:3000/api/opencode/servers/spawn", {
				method: "POST",
				body: JSON.stringify({ directory: "/etc/shadow" }),
			})

			const response = await POST(request)
			const data = await response.json()

			expect(response.status).toBe(400)
			expect(data.error).toContain("Cannot spawn server in system directory")
		})

		it("rejects /root directory", async () => {
			const request = new NextRequest("http://localhost:3000/api/opencode/servers/spawn", {
				method: "POST",
				body: JSON.stringify({ directory: "/root" }),
			})

			const response = await POST(request)
			const data = await response.json()

			expect(response.status).toBe(400)
			expect(data.error).toContain("Cannot spawn server in system directory")
		})

		it("rejects /proc directory", async () => {
			const request = new NextRequest("http://localhost:3000/api/opencode/servers/spawn", {
				method: "POST",
				body: JSON.stringify({ directory: "/proc/1" }),
			})

			const response = await POST(request)
			const data = await response.json()

			expect(response.status).toBe(400)
			expect(data.error).toContain("Cannot spawn server in system directory")
		})

		it("rejects /var directory", async () => {
			const request = new NextRequest("http://localhost:3000/api/opencode/servers/spawn", {
				method: "POST",
				body: JSON.stringify({ directory: "/var/log" }),
			})

			const response = await POST(request)
			const data = await response.json()

			expect(response.status).toBe(400)
			expect(data.error).toContain("Cannot spawn server in system directory")
		})

		it("rejects /sys directory", async () => {
			const request = new NextRequest("http://localhost:3000/api/opencode/servers/spawn", {
				method: "POST",
				body: JSON.stringify({ directory: "/sys/class" }),
			})

			const response = await POST(request)
			const data = await response.json()

			expect(response.status).toBe(400)
			expect(data.error).toContain("Cannot spawn server in system directory")
		})

		it("rejects /dev directory", async () => {
			const request = new NextRequest("http://localhost:3000/api/opencode/servers/spawn", {
				method: "POST",
				body: JSON.stringify({ directory: "/dev/shm" }),
			})

			const response = await POST(request)
			const data = await response.json()

			expect(response.status).toBe(400)
			expect(data.error).toContain("Cannot spawn server in system directory")
		})

		it("rejects /boot directory", async () => {
			const request = new NextRequest("http://localhost:3000/api/opencode/servers/spawn", {
				method: "POST",
				body: JSON.stringify({ directory: "/boot/grub" }),
			})

			const response = await POST(request)
			const data = await response.json()

			expect(response.status).toBe(400)
			expect(data.error).toContain("Cannot spawn server in system directory")
		})

		it("rejects /sbin directory", async () => {
			const request = new NextRequest("http://localhost:3000/api/opencode/servers/spawn", {
				method: "POST",
				body: JSON.stringify({ directory: "/sbin" }),
			})

			const response = await POST(request)
			const data = await response.json()

			expect(response.status).toBe(400)
			expect(data.error).toContain("Cannot spawn server in system directory")
		})

		it("rejects /bin directory", async () => {
			const request = new NextRequest("http://localhost:3000/api/opencode/servers/spawn", {
				method: "POST",
				body: JSON.stringify({ directory: "/bin" }),
			})

			const response = await POST(request)
			const data = await response.json()

			expect(response.status).toBe(400)
			expect(data.error).toContain("Cannot spawn server in system directory")
		})

		it("rejects /usr directory", async () => {
			const request = new NextRequest("http://localhost:3000/api/opencode/servers/spawn", {
				method: "POST",
				body: JSON.stringify({ directory: "/usr/local/bin" }),
			})

			const response = await POST(request)
			const data = await response.json()

			expect(response.status).toBe(400)
			expect(data.error).toContain("Cannot spawn server in system directory")
		})

		it("rejects macOS /Library directory", async () => {
			const request = new NextRequest("http://localhost:3000/api/opencode/servers/spawn", {
				method: "POST",
				body: JSON.stringify({ directory: "/Library/Preferences" }),
			})

			const response = await POST(request)
			const data = await response.json()

			expect(response.status).toBe(400)
			expect(data.error).toContain("Cannot spawn server in system directory")
		})

		it("rejects macOS /System directory", async () => {
			const request = new NextRequest("http://localhost:3000/api/opencode/servers/spawn", {
				method: "POST",
				body: JSON.stringify({ directory: "/System/Library" }),
			})

			const response = await POST(request)
			const data = await response.json()

			expect(response.status).toBe(400)
			expect(data.error).toContain("Cannot spawn server in system directory")
		})

		it("rejects macOS /Applications directory", async () => {
			const request = new NextRequest("http://localhost:3000/api/opencode/servers/spawn", {
				method: "POST",
				body: JSON.stringify({ directory: "/Applications" }),
			})

			const response = await POST(request)
			const data = await response.json()

			expect(response.status).toBe(400)
			expect(data.error).toContain("Cannot spawn server in system directory")
		})
	})

	describe("Existing Server Detection", () => {
		it("returns existing server if found", async () => {
			const existingServer = {
				port: 4056,
				pid: 12345,
				directory: "/home/user/project",
			}

			global.fetch = vi.fn().mockResolvedValue({
				ok: true,
				json: vi.fn().mockResolvedValue([existingServer]),
			}) as unknown as typeof fetch

			const request = new NextRequest("http://localhost:3000/api/opencode/servers/spawn", {
				method: "POST",
				body: JSON.stringify({ directory: "/home/user/project" }),
			})

			const response = await POST(request)
			const data = await response.json()

			expect(response.status).toBe(200)
			expect(data).toEqual(existingServer)
		})
	})

	describe("Successful Spawn", () => {
		it("spawns server and returns port/pid/directory", async () => {
			const mockFetch = vi.fn()
			mockFetch
				.mockResolvedValueOnce({
					ok: true,
					json: vi.fn().mockResolvedValue([]),
				})
				.mockResolvedValueOnce({
					ok: true,
					json: vi.fn().mockResolvedValue({ worktree: "/home/user/project" }),
				})
			global.fetch = mockFetch as unknown as typeof fetch

			const request = new NextRequest("http://localhost:3000/api/opencode/servers/spawn", {
				method: "POST",
				body: JSON.stringify({ directory: "/home/user/project" }),
			})

			const response = await POST(request)
			const data = await response.json()

			expect(response.status).toBe(200)
			expect(data.port).toBeDefined()
			expect(data.pid).toBeDefined()
			expect(data.directory).toBe("/home/user/project")
		})
	})

	describe("Error Handling", () => {
		it("returns 500 on spawn failure", async () => {
			const { spawn } = await import("child_process")
			const originalSpawn = spawn
			;(spawn as ReturnType<typeof vi.fn>).mockImplementationOnce(() => {
				throw new Error("spawn failed")
			})

			global.fetch = vi.fn().mockResolvedValue({
				ok: true,
				json: vi.fn().mockResolvedValue([]),
			}) as unknown as typeof fetch

			const request = new NextRequest("http://localhost:3000/api/opencode/servers/spawn", {
				method: "POST",
				body: JSON.stringify({ directory: "/home/user/project" }),
			})

			const response = await POST(request)
			const data = await response.json()

			expect(response.status).toBe(500)
			expect(data.error).toBe("Failed to spawn server")
			;(spawn as ReturnType<typeof vi.fn>).mockImplementation(
				originalSpawn as ReturnType<typeof vi.fn>,
			)
		})

		it(
			"returns 500 when server fails to start (waitForServer returns null)",
			{ timeout: 15000 },
			async () => {
				const { spawn } = await import("child_process")
				;(spawn as ReturnType<typeof vi.fn>).mockReturnValueOnce({
					pid: 12345,
					unref: vi.fn(),
				})

				let callCount = 0
				global.fetch = vi.fn().mockImplementation(async () => {
					callCount++
					if (callCount === 1) {
						return { ok: true, json: vi.fn().mockResolvedValue([]) }
					}
					return { ok: false, status: 404 }
				}) as unknown as typeof fetch

				const request = new NextRequest("http://localhost:3000/api/opencode/servers/spawn", {
					method: "POST",
					body: JSON.stringify({ directory: "/home/user/project" }),
				})

				const response = await POST(request)
				const data = await response.json()

				expect(response.status).toBe(500)
				expect(data.error).toBe("Server failed to start within timeout")
			},
		)

		it("handles non-Error exceptions gracefully", async () => {
			const request = new NextRequest("http://localhost:3000/api/opencode/servers/spawn", {
				method: "POST",
				body: JSON.stringify({ directory: "/home/user/project" }),
			})

			const originalJson = request.json.bind(request)
			request.json = (() => {
				throw "string error"
			}) as typeof request.json

			const response = await POST(request as unknown as Request)
			const data = await response.json()

			expect(response.status).toBe(500)
			expect(data.error).toBe("Failed to spawn server")
			expect(data.message).toBe("Unknown error")

			request.json = originalJson
		})

		it("handles null pid by not attempting to kill process", { timeout: 15000 }, async () => {
			const { spawn } = await import("child_process")
			;(spawn as ReturnType<typeof vi.fn>).mockReturnValueOnce({
				pid: null,
				unref: vi.fn(),
			})

			let callCount = 0
			global.fetch = vi.fn().mockImplementation(async () => {
				callCount++
				if (callCount === 1) {
					return { ok: true, json: vi.fn().mockResolvedValue([]) }
				}
				return { ok: false, status: 404 }
			}) as unknown as typeof fetch

			const request = new NextRequest("http://localhost:3000/api/opencode/servers/spawn", {
				method: "POST",
				body: JSON.stringify({ directory: "/home/user/project" }),
			})

			const response = await POST(request)
			const data = await response.json()

			expect(response.status).toBe(500)
			expect(data.error).toBe("Server failed to start within timeout")
		})
	})
})
