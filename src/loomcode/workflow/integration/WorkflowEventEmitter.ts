/**
 * LoomCode Workflow Event Emitter
 *
 * Handles event distribution for workflow progress updates.
 */

import { WorkflowEvent } from "../runner/types"

export type WorkflowEventListener = (event: WorkflowEvent) => void

/**
 * Simple event emitter for workflow events
 */
export class WorkflowEventEmitter {
	private listeners: Set<WorkflowEventListener> = new Set()
	private eventHistory: WorkflowEvent[] = []
	private maxHistorySize = 1000

	/**
	 * Add an event listener
	 */
	addListener(listener: WorkflowEventListener): void {
		this.listeners.add(listener)
	}

	/**
	 * Remove an event listener
	 */
	removeListener(listener: WorkflowEventListener): void {
		this.listeners.delete(listener)
	}

	/**
	 * Emit an event to all listeners
	 */
	emit(event: WorkflowEvent): void {
		// Add to history
		this.eventHistory.push(event)
		if (this.eventHistory.length > this.maxHistorySize) {
			this.eventHistory.shift()
		}

		// Notify listeners
		for (const listener of this.listeners) {
			try {
				listener(event)
			} catch (error) {
				console.error("Error in workflow event listener:", error)
			}
		}
	}

	/**
	 * Get event history
	 */
	getHistory(): WorkflowEvent[] {
		return [...this.eventHistory]
	}

	/**
	 * Get events for a specific task
	 */
	getEventsForTask(taskId: string): WorkflowEvent[] {
		return this.eventHistory.filter((e) => e.taskId === taskId)
	}

	/**
	 * Clear event history
	 */
	clearHistory(): void {
		this.eventHistory = []
	}

	/**
	 * Clear all listeners
	 */
	clearListeners(): void {
		this.listeners.clear()
	}
}
