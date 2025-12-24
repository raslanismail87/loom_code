import { describe, it } from "mocha"
import "should"
import { filterTodosForRetry } from "../retry"

describe("LoomCode retry handling", () => {
	it("filters todos by redoTodoIds with fallback", () => {
		const todoList = {
			todos: [
				{ id: "a", title: "A", acceptanceChecks: [] },
				{ id: "b", title: "B", acceptanceChecks: [] },
			],
		}

		const filtered = filterTodosForRetry(todoList, ["b"])
		filtered.todos.length.should.equal(1)
		filtered.todos[0].id.should.equal("b")

		const fallback = filterTodosForRetry(todoList, ["missing"])
		fallback.todos.length.should.equal(2)
	})
})
