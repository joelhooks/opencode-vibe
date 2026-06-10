/**
 * Spawn OpenCode Server API Route
 *
 * Spawns a headless opencode server for a given directory if none exists.
 * Uses `opencode serve` command to start the server in the background.
 *
 * POST /api/opencode/servers/spawn
 * Body: { directory: string }
 * Returns: { port: number; pid: number; directory: string } or { error: string }
 *
 * Security:
 * - Directory is canonicalized (resolve + realpath) to prevent path traversal
 * - Sensitive system directories are blocked
 * - Directory must exist and be a directory (not a file)
 */

import { spawn } from "child_process"
import { NextResponse } from "next/server"
import { resolve, isAbsolute } from "path"
import { realpath, stat } from "fs/promises"

interface SpawnRequest {
	directory: string
}

interface DiscoveredServer {
	port: number
	pid: number
	directory: string
}

/**
 * Blocked directory prefixes — spawning servers in these paths is dangerous
 * (system files, credentials, secrets, etc.)
 */
const BLOCKED_PREFIXES = [
	"/etc",
	"/root",
	"/var",
	"/sys",
	"/proc",
	"/dev",
	"/boot",
	"/sbin",
	"/bin",
	"/usr",
	"/Library",
	"/System",
	"/Applications",
]

/**
 * Canonicalize and validate a directory path.
 * - Resolves relative paths to absolute
 * - Resolves symlinks via realpath
 * - Verifies the path exists and is a directory
 * - Blocks sensitive system directories
 *
 * @returns The canonicalized absolute path, or an error message
 */
async function validateDirectory(
	directory: string,
): Promise<{ valid: true; canonical: string } | { valid: false; error: string }> {
	if (!directory || typeof directory !== "string") {
		return { valid: false, error: "directory is required" }
	}

	const absolutePath = isAbsolute(directory) ? directory : resolve(directory)
	const normalizedPath = absolutePath.replace(/\/+$/, "")

	for (const prefix of BLOCKED_PREFIXES) {
		if (normalizedPath === prefix || normalizedPath.startsWith(`${prefix}/`)) {
			return { valid: false, error: `Cannot spawn server in system directory: ${prefix}` }
		}
	}

	let canonical: string
	try {
		canonical = await realpath(absolutePath)
	} catch {
		return { valid: false, error: `Directory does not exist: ${directory}` }
	}

	try {
		const fileStat = await stat(canonical)
		if (!fileStat.isDirectory()) {
			return { valid: false, error: `Path is not a directory: ${directory}` }
		}
	} catch {
		return { valid: false, error: `Cannot access directory: ${directory}` }
	}

	return { valid: true, canonical }
}

/**
 * Check if a server already exists for this directory
 */
async function findExistingServer(directory: string): Promise<DiscoveredServer | null> {
	try {
		const res = await fetch("http://127.0.0.1:8423/api/opencode/servers", {
			signal: AbortSignal.timeout(2000),
		})
		if (!res.ok) return null

		const servers: DiscoveredServer[] = await res.json()
		return servers.find((s) => s.directory === directory) ?? null
	} catch {
		return null
	}
}

/**
 * Wait for server to be ready by polling /project/current
 */
async function waitForServer(
	port: number,
	directory: string,
	timeoutMs = 10000,
): Promise<DiscoveredServer | null> {
	const startTime = Date.now()
	const pollInterval = 200

	while (Date.now() - startTime < timeoutMs) {
		try {
			const res = await fetch(`http://127.0.0.1:${port}/project/current`, {
				signal: AbortSignal.timeout(500),
			})

			if (res.ok) {
				const project = await res.json()
				if (project.worktree === directory) {
					// Get PID from lsof
					const { exec } = await import("child_process")
					const { promisify } = await import("util")
					const execAsync = promisify(exec)

					try {
						const { stdout } = await execAsync(
							`lsof -iTCP:${port} -sTCP:LISTEN -P -n 2>/dev/null | awk 'NR==2 {print $2}'`,
						)
						const pid = parseInt(stdout.trim(), 10) || 0

						return { port, pid, directory }
					} catch {
						return { port, pid: 0, directory }
					}
				}
			}
		} catch {
			// Server not ready yet
		}

		await new Promise((r) => setTimeout(r, pollInterval))
	}

	return null
}

/**
 * Find an available port
 */
async function findAvailablePort(): Promise<number> {
	const { createServer } = await import("net")

	return new Promise((resolve, reject) => {
		const server = createServer()
		server.listen(0, "127.0.0.1", () => {
			const address = server.address()
			if (address && typeof address === "object") {
				const port = address.port
				server.close(() => resolve(port))
			} else {
				server.close(() => reject(new Error("Could not get port")))
			}
		})
		server.on("error", reject)
	})
}

export async function POST(request: Request) {
	try {
		const body: SpawnRequest = await request.json()
		const { directory } = body

		const validation = await validateDirectory(directory)
		if (!validation.valid) {
			return NextResponse.json({ error: validation.error }, { status: 400 })
		}

		const canonicalDir = validation.canonical

		const existing = await findExistingServer(canonicalDir)
		if (existing) {
			return NextResponse.json(existing)
		}

		const port = await findAvailablePort()

		const child = spawn("opencode", ["serve", "--port", String(port)], {
			cwd: canonicalDir,
			detached: true,
			stdio: "ignore",
			env: {
				...process.env,
				OPENCODE_HEADLESS: "1",
			},
		})

		child.unref()

		const server = await waitForServer(port, canonicalDir)

		if (!server) {
			if (child.pid != null) {
				try {
					process.kill(-child.pid, "SIGTERM")
				} catch {
					// Process may have already exited
				}
			}

			return NextResponse.json({ error: "Server failed to start within timeout" }, { status: 500 })
		}

		return NextResponse.json(server)
	} catch (error) {
		console.error("[spawn-server] Error:", error)
		return NextResponse.json(
			{
				error: "Failed to spawn server",
				message: error instanceof Error ? error.message : "Unknown error",
			},
			{ status: 500 },
		)
	}
}
