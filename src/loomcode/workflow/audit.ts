import { mkdir, writeFile } from "node:fs/promises"
import { ensureTaskDirectoryExists } from "@core/storage/disk"
import * as path from "path"

export async function writeLoomCodeAuditLog(params: {
	taskId: string
	sessionId: string
	files: string[]
	diff: string
}): Promise<void> {
	const taskDir = await ensureTaskDirectoryExists(params.taskId)
	const auditDir = path.join(taskDir, "loomcode")
	await mkdir(auditDir, { recursive: true })
	const entry = {
		ts: new Date().toISOString(),
		sessionId: params.sessionId,
		files: params.files,
		diff: params.diff,
	}
	const auditPath = path.join(auditDir, "audit.jsonl")
	await writeFile(auditPath, `${JSON.stringify(entry)}\n`, { flag: "a" })
}
