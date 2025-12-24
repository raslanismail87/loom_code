import { TodoList } from "./schemas"

export function filterTodosForRetry(todoList: TodoList, redoTodoIds: string[]): TodoList {
	if (!redoTodoIds.length) {
		return todoList
	}
	const ids = new Set(redoTodoIds)
	const filtered = todoList.todos.filter((todo) => ids.has(todo.id))
	return {
		todos: filtered.length ? filtered : todoList.todos,
	}
}
