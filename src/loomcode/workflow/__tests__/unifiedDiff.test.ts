import { describe, it } from "mocha"
import "should"
import { unifiedDiffToApplyPatch, validateUnifiedDiffPaths } from "../unifiedDiff"

describe("LoomCode unified diff handling", () => {
	it("converts unified diff to apply patch format", () => {
		const diff = `diff --git a/src/foo.txt b/src/foo.txt
index 111..222 100644
--- a/src/foo.txt
+++ b/src/foo.txt
@@
-old
+new
`
		const { patch } = unifiedDiffToApplyPatch(diff)
		patch.should.containEql("*** Begin Patch")
		patch.should.containEql("*** Update File: src/foo.txt")
	})

	it("rejects path traversal outside workspace", async () => {
		const diff = `diff --git a/../outside.txt b/../outside.txt
--- a/../outside.txt
+++ b/../outside.txt
@@
-old
+new
`
		let didThrow = false
		try {
			await validateUnifiedDiffPaths(diff, process.cwd())
		} catch (_error) {
			didThrow = true
		}
		didThrow.should.equal(true)
	})
})
