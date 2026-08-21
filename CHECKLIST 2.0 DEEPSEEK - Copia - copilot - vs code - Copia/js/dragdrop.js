// js/dragdrop.js
// ===== DRAG & DROP SYSTEM (Completo e Unificado) =====
const DragDropSystem = {
    _isProcessingDrop: false,
    _dragTimeout: null,

    // ==========================================
    // ---- 1. DRAG & DROP DE TAREFAS ----
    // ==========================================
    handleTaskDragStart(event, taskId) {
        try {
            event.dataTransfer.setData('text/plain', `task:${taskId}`);
            InteractionState.dragState.task.draggedTaskId = taskId;
            setTimeout(() => {
                const element = document.querySelector(`[data-task-id="${taskId}"]`);
                if (element) element.classList.add('dragging');
            }, 0);
        } catch (error) {}
    },

    handleTaskDragEnd(event) {
        try {
            const taskId = InteractionState.dragState.task.draggedTaskId;
            if (taskId) {
                const element = document.querySelector(`[data-task-id="${taskId}"]`);
                if (element) element.classList.remove('dragging');
            }
            this._cleanupTaskDragState();
        } catch (error) {}
    },

    handleTaskDragOver(event, taskId) {
        event.preventDefault();
        try {
            const draggedId = InteractionState.dragState.task.draggedTaskId;
            if (!draggedId || draggedId === taskId) return;

            const element = event.currentTarget;
            if (!element) return;

            const rect = element.getBoundingClientRect();
            const relativeY = event.clientY - rect.top;
            const position = relativeY < rect.height / 2 ? 'top' : 'bottom';

            InteractionState.dragState.task.overTaskId = taskId;
            InteractionState.dragState.task.position = position;
            InteractionState.dragState.task.lastUpdate = Date.now();

            document.querySelectorAll('.task-card.drag-over-top, .task-card.drag-over-bottom')
                .forEach(el => el.classList.remove('drag-over-top', 'drag-over-bottom'));

            element.classList.add(`drag-over-${position}`);
        } catch (error) {}
    },

    handleTaskDragLeave(event) {
        try {
            const element = event.currentTarget;
            if (element) {
                element.classList.remove('drag-over-top', 'drag-over-bottom');
            }
        } catch (error) {}
    },

    handleTaskDrop(event, targetTaskId) {
        event.preventDefault();
        if (this._isProcessingDrop) return;
        this._isProcessingDrop = true;

        try {
            const draggedId = InteractionState.dragState.task.draggedTaskId;
            const overId = InteractionState.dragState.task.overTaskId;
            const position = InteractionState.dragState.task.position;

            if (!draggedId || !overId || draggedId === overId || !position) {
                this._cleanupTaskDragState();
                return;
            }

            const draggedTask = TaskDataManager.getTaskById(draggedId);
            const targetTask = TaskDataManager.getTaskById(overId);
            if (!draggedTask || !targetTask) {
                this._cleanupTaskDragState();
                return;
            }

            if (draggedTask.columnType !== targetTask.columnType) {
                this._moveTaskBetweenColumns(draggedTask, targetTask.columnType, targetTask, position);
            } else {
                this._reorderTasksInSameColumn(draggedTask, targetTask, position);
            }

            StorageManager.save();
            this._triggerDebouncedRender();

            const targetElement = document.querySelector(`[data-task-id="${targetTaskId}"]`);
            if (targetElement) {
                targetElement.classList.add('drop-complete');
                setTimeout(() => targetElement.classList.remove('drop-complete'), 500);
            }
        } catch (error) {
            if (typeof process !== 'undefined' && process.env && process.env.NODE_ENV === 'development') {
                console.warn('[DragDrop] Erro no drop de tarefa:', error);
            }
        } finally {
            this._cleanupTaskDragState();
            setTimeout(() => {
                this._isProcessingDrop = false;
            }, 100);
        }
    },

    // Métodos auxiliares para tarefas
    _moveTaskBetweenColumns(draggedTask, targetColumnType, targetTask, position) {
        draggedTask.columnType = targetColumnType;

        const columnTasks = TaskDataManager.getTasksByColumnType(targetColumnType)
            .filter(t => t.id !== draggedTask.id)
            .sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0));

        const targetIndex = columnTasks.findIndex(t => t.id === targetTask.id);
        let insertIndex = position === 'top' ? targetIndex : targetIndex + 1;
        columnTasks.splice(insertIndex, 0, draggedTask);

        columnTasks.forEach((task, index) => {
            task.sortOrder = index;
        });

        if (!TaskState.columnTypeOrder.includes(targetColumnType)) {
            TaskState.columnTypeOrder.push(targetColumnType);
        }
    },

    _reorderTasksInSameColumn(draggedTask, targetTask, position) {
        const columnType = draggedTask.columnType;
        const columnTasks = TaskDataManager.getTasksByColumnType(columnType)
            .filter(t => t.id !== draggedTask.id)
            .sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0));

        const targetIndex = columnTasks.findIndex(t => t.id === targetTask.id);
        let insertIndex = position === 'top' ? targetIndex : targetIndex + 1;
        columnTasks.splice(insertIndex, 0, draggedTask);

        columnTasks.forEach((task, index) => {
            task.sortOrder = index;
        });
    },

    _cleanupTaskDragState() {
        document.querySelectorAll('.task-card.drag-over-top, .task-card.drag-over-bottom')
            .forEach(el => el.classList.remove('drag-over-top', 'drag-over-bottom'));
        InteractionState.dragState.task = { draggedTaskId: null, overTaskId: null, position: null, lastUpdate: 0 };
    },

    // ==========================================
    // ---- 2. DRAG & DROP DE COLUNAS ----
    // ==========================================
    handleColumnDragStart(event, columnType) {
        try {
            if (event.target.closest('.column-resize-handle') ||
                ColumnResizeSystem.isResizing ||
                document.body.classList.contains('col-resizing')) {
                event.preventDefault();
                return;
            }
            event.dataTransfer.setData('text/plain', `column:${columnType}`);
            InteractionState.dragState.column.draggedColumnType = columnType;
            setTimeout(() => {
                const element = event.currentTarget;
                if (element) element.classList.add('dragging');
            }, 0);
        } catch (error) {}
    },

    handleColumnDragEnd(event) {
        document.querySelectorAll('.column.dragging, .column.drag-over-left, .column.drag-over-right')
            .forEach(el => el.classList.remove('dragging', 'drag-over-left', 'drag-over-right'));
        InteractionState.dragState.column = { draggedColumnType: null, overColumnType: null, position: null };
    },

    handleColumnDragOver(event, columnType) {
        event.preventDefault();
        try {
            if (InteractionState.dragState.task.draggedTaskId) {
                document.querySelectorAll('.column.drop-target').forEach(el => el.classList.remove('drop-target'));
                const element = event.currentTarget;
                if (element) element.classList.add('drop-target');
                return;
            }
            if (!InteractionState.dragState.column.draggedColumnType) return;
            if (InteractionState.dragState.column.draggedColumnType === columnType) return;

            const element = event.currentTarget;
            if (!element) return;

            const rect = element.getBoundingClientRect();
            const relativeX = event.clientX - rect.left;
            const position = relativeX < rect.width / 2 ? 'left' : 'right';

            InteractionState.dragState.column.overColumnType = columnType;
            InteractionState.dragState.column.position = position;

            document.querySelectorAll('.column.drag-over-left, .column.drag-over-right')
                .forEach(el => el.classList.remove('drag-over-left', 'drag-over-right'));

            element.classList.add(`drag-over-${position}`);
        } catch (error) {}
    },

    handleColumnDrop(event, columnType) {
        event.preventDefault();
        try {
            if (InteractionState.dragState.task.draggedTaskId) {
                document.querySelectorAll('.column.drop-target').forEach(el => el.classList.remove('drop-target'));
                return;
            }

            const draggedColumnType = InteractionState.dragState.column.draggedColumnType;
            const overColumnType = InteractionState.dragState.column.overColumnType;
            const position = InteractionState.dragState.column.position;

            if (!draggedColumnType || !overColumnType || draggedColumnType === overColumnType) {
                this._cleanupColumnDragState();
                return;
            }

            const srcIndex = TaskState.columnTypeOrder.indexOf(draggedColumnType);
            const targetIndex = TaskState.columnTypeOrder.indexOf(overColumnType);
            if (srcIndex === -1 || targetIndex === -1) return;

            const newOrder = [...TaskState.columnTypeOrder];
            newOrder.splice(srcIndex, 1);

            const newTargetIndex = newOrder.indexOf(overColumnType);
            let insertIndex = position === 'left' ? newTargetIndex : newTargetIndex + 1;
            insertIndex = Math.max(0, Math.min(insertIndex, newOrder.length));

            newOrder.splice(insertIndex, 0, draggedColumnType);
            TaskState.columnTypeOrder = newOrder;

            StorageManager.save();
            EventBus.emit('render:required');
        } catch (error) {
        } finally {
            this._cleanupColumnDragState();
        }
    },

    _cleanupColumnDragState() {
        InteractionState.dragState.column = { draggedColumnType: null, overColumnType: null, position: null };
        document.querySelectorAll('.column.drop-target, .column.drag-over-left, .column.drag-over-right')
            .forEach(el => el.classList.remove('drop-target', 'drag-over-left', 'drag-over-right'));
    },

    // ==========================================
    // ---- 3. DRAG & DROP DE SUBITENS ----
    // ==========================================
    handleSubtaskDragStart(event, taskId, subtaskId) {
        try {
            event.dataTransfer.setData('text/plain', `subtask:${taskId}:${subtaskId}`);
            InteractionState.dragState.subtask.draggedTaskId = taskId;
            InteractionState.dragState.subtask.draggedSubtaskId = subtaskId;
            setTimeout(() => {
                const element = document.querySelector(`[data-sub-id="${subtaskId}"]`);
                if (element) element.classList.add('dragging');
            }, 0);
        } catch (error) {}
    },

    handleSubtaskDragEnd(event) {
        try {
            const taskId = InteractionState.dragState.subtask.draggedTaskId;
            const subtaskId = InteractionState.dragState.subtask.draggedSubtaskId;
            if (taskId && subtaskId) {
                const element = document.querySelector(`[data-sub-id="${subtaskId}"]`);
                if (element) element.classList.remove('dragging');
            }
            this._cleanupSubtaskDragState();
        } catch (error) {}
    },

    handleSubtaskDragOver(event, taskId, subtaskId) {
        event.preventDefault();
        try {
            if (InteractionState.dragState.subtask.draggedSubtaskId === subtaskId) return;
            const element = event.currentTarget;
            if (!element) return;

            const rect = element.getBoundingClientRect();
            const relativeY = event.clientY - rect.top;
            const position = relativeY < rect.height / 2 ? 'top' : 'bottom';

            InteractionState.dragState.subtask.overSubtaskId = subtaskId;
            InteractionState.dragState.subtask.position = position;

            document.querySelectorAll('.subtask-card.drag-over-top, .subtask-card.drag-over-bottom')
                .forEach(el => el.classList.remove('drag-over-top', 'drag-over-bottom'));

            element.classList.add(`drag-over-${position}`);
        } catch (error) {}
    },

    handleSubtaskDrop(event, taskId, subtaskId) {
        event.preventDefault();
        if (this._isProcessingDrop) return;
        this._isProcessingDrop = true;

        try {
            const draggedTaskId = InteractionState.dragState.subtask.draggedTaskId;
            const draggedSubtaskId = InteractionState.dragState.subtask.draggedSubtaskId;
            const overSubtaskId = InteractionState.dragState.subtask.overSubtaskId;
            const position = InteractionState.dragState.subtask.position;

            if (!draggedSubtaskId || !overSubtaskId || draggedSubtaskId === overSubtaskId || taskId !== draggedTaskId) {
                this._cleanupSubtaskDragState();
                return;
            }

            const task = TaskDataManager.getTaskById ? TaskDataManager.getTaskById(taskId) : TaskState.tasks.find(t => t.id === taskId);
            if (!task || !task.subtasks) {
                this._cleanupSubtaskDragState();
                return;
            }

            const draggedIndex = task.subtasks.findIndex(sub => sub.id === draggedSubtaskId);
            const overIndex = task.subtasks.findIndex(sub => sub.id === overSubtaskId);
            if (draggedIndex === -1 || overIndex === -1) {
                this._cleanupSubtaskDragState();
                return;
            }

            const [draggedSubtask] = task.subtasks.splice(draggedIndex, 1);
            let newIndex = position === 'top' ? overIndex : overIndex + 1;
            if (newIndex > draggedIndex) newIndex--;
            task.subtasks.splice(newIndex, 0, draggedSubtask);

            StorageManager.save();
            this._triggerDebouncedRender();
        } catch (error) {
        } finally {
            this._cleanupSubtaskDragState();
            setTimeout(() => {
                this._isProcessingDrop = false;
            }, 100);
        }
    },

    _cleanupSubtaskDragState() {
        document.querySelectorAll('.subtask-card.drag-over-top, .subtask-card.drag-over-bottom')
            .forEach(el => el.classList.remove('drag-over-top', 'drag-over-bottom'));
        InteractionState.dragState.subtask = { draggedTaskId: null, draggedSubtaskId: null, overSubtaskId: null, position: null };
    },

    // ==========================================
    // ---- AUXILIARES GERAIS ----
    // ==========================================
    _triggerDebouncedRender() {
        if (this._dragTimeout) clearTimeout(this._dragTimeout);
        this._dragTimeout = setTimeout(() => {
            EventBus.emit('render:required');
            this._dragTimeout = null;
        }, 50);
    }
};

window.DragDropSystem = DragDropSystem;