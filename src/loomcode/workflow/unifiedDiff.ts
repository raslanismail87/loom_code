import { resolveWorkspacePath } from "@core/workspace"
import { isLocatedInPath } from "@utils/path"
import { parsePatch } from "diff"
import * as path from "path"

type DiffFile = {
	path: string
	kind: "add" | "update" | "delete"
}

const DEV_NULL = "/dev/null"

function normalizeDiffPath(fileName?: string | null): string | null {
	if (!fileName) {
		return null
	}
	if (fileName.startsWith("a/") || fileName.startsWith("b/")) {
		return fileName.slice(2)
	}
	return fileName
}

export function getUnifiedDiffFiles(unifiedDiff: string): DiffFile[] {
	const patches = parsePatch(unifiedDiff)
	return patches
		.map((patch) => {
			const oldFile = normalizeDiffPath(patch.oldFileName)
			const newFile = normalizeDiffPath(patch.newFileName)
			if (!oldFile && !newFile) {
				return null
			}
			if (oldFile === DEV_NULL || oldFile === "dev/null") {
				return { path: newFile ?? "", kind: "add" }
			}
			if (newFile === DEV_NULL || newFile === "dev/null") {
				return { path: oldFile ?? "", kind: "delete" }
			}
			return { path: newFile ?? oldFile ?? "", kind: "update" }
		})
		.filter((item): item is DiffFile => !!item && !!item.path)
}

export async function validateUnifiedDiffPaths(unifiedDiff: string, cwd: string): Promise<void> {
	const files = getUnifiedDiffFiles(unifiedDiff)
	for (const file of files) {
		const resolved = resolveWorkspacePath(cwd, file.path)
		const resolvedPath = typeof resolved === "string" ? resolved : resolved?.absolutePath
		const inWorkspace = isLocatedInPath(cwd, resolvedPath ?? path.join(cwd, file.path))
		if (!inWorkspace) {
			throw new Error(`Diff path outside workspace: ${file.path}`)
		}
	}
}

export function unifiedDiffToApplyPatch(unifiedDiff: string): { patch: string; files: string[]; diffSize: number } {
	const patches = parsePatch(unifiedDiff)
	const patchLines: string[] = ["*** Begin Patch"]
	const files: string[] = []
	let diffSize = 0

	for (const patch of patches) {
		const oldFile = normalizeDiffPath(patch.oldFileName)
		const newFile = normalizeDiffPath(patch.newFileName)
		const isAdd = oldFile === DEV_NULL || oldFile === "dev/null"
		const isDelete = newFile === DEV_NULL || newFile === "dev/null"
		const target = isDelete ? oldFile : newFile

		if (!target) {
			continue
		}

		files.push(target)

		if (isAdd) {
			patchLines.push(`*** Add File: ${target}`)
			for (const hunk of patch.hunks) {
				for (const line of hunk.lines) {
					if (line.startsWith("+++") || line.startsWith("---") || line.startsWith("\\")) {
						continue
					}
					if (line.startsWith("+")) {
						patchLines.push(`+${line.slice(1)}`)
						diffSize++
					}
				}
			}
			continue
		}

		if (isDelete) {
			patchLines.push(`*** Delete File: ${target}`)
			continue
		}

		patchLines.push(`*** Update File: ${target}`)
		patchLines.push("@@")
		for (const [index, hunk] of patch.hunks.entries()) {
			if (index > 0) {
				patchLines.push("@@")
			}
			for (const line of hunk.lines) {
				if (line.startsWith("+++") || line.startsWith("---") || line.startsWith("\\")) {
					continue
				}
				if (line.startsWith("+") || line.startsWith("-") || line.startsWith(" ")) {
					if (line.startsWith("+") || line.startsWith("-")) {
						diffSize++
					}
					patchLines.push(line)
				} else {
					patchLines.push(` ${line}`)
				}
			}
		}
	}

	patchLines.push("*** End Patch")
	return { patch: patchLines.join("\n"), files, diffSize }
}
