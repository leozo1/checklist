// js/taskManager.js

// NOTA DE ARQUITETURA (FASE 1.2): 
// O `RecurrenceManager` será modularizado na próxima etapa. 
// Para que o sistema não quebre temporariamente, inserimos verificações defensivas 
// (ex: `window.RecurrenceManager`). Assim que criarmos o `recurrence.js`, 
// nós faremos a importação oficial aqui no topo.

const TaskDataManager = {
    _idSeq: 0,

    _generateTaskId() {
        this._idSeq = (this._idSeq + 1) % 1000;
        return Date.now() * 1000 + this._idSeq;
    },
    
    createTask(taskData) {
        // Validações defensivas
        if (!taskData.title || !taskData.title.trim()) {
            console.error('[TaskDataManager] Tentativa de criar tarefa sem título', taskData);
            taskData.title = 'Nova Tarefa'; 
        }

        if (!taskData.columnType || !taskData.columnType.trim()) {
            console.error('[TaskDataManager] Tentativa de criar tarefa sem tipo da coluna', taskData);
            taskData.columnType = 'Geral'; 
        }

        const tasksOfSameType = TaskState.tasks.filter(t => t.columnType === taskData.columnType);
        const maxOrder = tasksOfSameType.reduce((max, task) => Math.max(max, task.sortOrder || 0), -1);
        const hasExplicitDate = !!taskData.dueDate;

        if (taskData.recurrenceType && taskData.recurrenceType !== 'none' && !taskData.dueDate) {
            taskData.dueDate = Utils.getTodayAsString();
            console.warn('⚠️ Tarefa recorrente sem data - usando hoje como padrão');
            
            // Refatoração: Substituída a chamada visual (NotificationSystem) por emissão de evento
            EventBus.emit('notification:show', {
                message: 'ℹ️ Data de vencimento definida para hoje automaticamente',
                duration: 2000
            });
        }

        let newTask = {
            id: this._generateTaskId(),
            title: taskData.title.trim(),
            columnType: taskData.columnType.trim(),
            cardColor: taskData.cardColor || '#313a45',
            isCompleted: false,
            // Fallback temporário para manter o estado funcional antes de importar o RecurrenceManager
            completionState: window.RecurrenceManager ? window.RecurrenceManager.COMPLETION_STATES.INCOMPLETE : 'incomplete',
            sortOrder: maxOrder + 1,
            isInCompactView: false,
            wasUserToggled: false,
            subtasks: taskData.subtasks || [],
            dueDate: taskData.dueDate || null,
            recurrenceType: taskData.recurrenceType || 'none',
            lastCompletedDate: null,
            description: taskData.description || '',
            hasExplicitDate,
            tags: taskData.tags || [],
            completedForDueDate: null,
            lockUntilDate: null,
            completionHistory: [],
            expectedNextDueDate: null,
            shouldAutoReset: taskData.shouldAutoReset !== undefined ? taskData.shouldAutoReset : true,
            createdAt: new Date().toISOString(),
            anchorDate: taskData.anchorDate || taskData.dueDate || null,
            anchorDay: (() => {
                const date = taskData.anchorDate || taskData.dueDate;
                return date ? new Date(date + 'T00:00:00').getDay() : null;
            })(),
            anchorDayOfMonth: (() => {
                const date = taskData.anchorDate || taskData.dueDate;
                return date ? new Date(date + 'T00:00:00').getDate() : null;
            })()
        };

        if (window.RecurrenceManager) {
            newTask = window.RecurrenceManager.initializeTaskRecurrenceData(newTask);
        }

        TaskState.tasks.push(newTask);

        if (!TaskState.columnTypeOrder.includes(newTask.columnType)) {
            TaskState.columnTypeOrder.push(newTask.columnType);
        }

        StorageManager.save();
        EventBus.emit('task:created', { task: newTask });

        console.log('[TaskDataManager] Tarefa criada com sucesso', {
            id: newTask.id,
            title: newTask.title,
            columnType: newTask.columnType
        });

        return newTask;
    },

    updateTask(taskId, updates, shouldNotify = true) {
        console.log('[TaskDataManager] Atualizando tarefa', { taskId, updates });

        let updatedTask = null;
        let taskFound = false;

        TaskState.tasks = TaskState.tasks.map(task => {
            if (task.id !== taskId) return task;

            taskFound = true;
            const recurrenceChanged = updates.recurrenceType !== undefined && updates.recurrenceType !== task.recurrenceType;
            const dueDateChangedForRecurring = updates.dueDate !== undefined &&
                updates.dueDate !== task.dueDate &&
                (updates.recurrenceType !== undefined ? updates.recurrenceType : task.recurrenceType) !== 'none';

            let result = Object.assign({}, task, updates);

            // Proteger campos de âncora de recorrência contra sobrescrita acidental
            if (result.recurrenceType !== 'none') {
                result.anchorDate = updates.anchorDate !== undefined ? updates.anchorDate : task.anchorDate;
                result.anchorDay = updates.anchorDay !== undefined ? updates.anchorDay : task.anchorDay;
                result.anchorDayOfMonth = updates.anchorDayOfMonth !== undefined
                    ? updates.anchorDayOfMonth
                    : task.anchorDayOfMonth;
            }

            if (!recurrenceChanged && !dueDateChangedForRecurring) {
                ['recurrenceConfig', 'anchorDate', 'anchorDay', 'anchorDayOfMonth', 'expectedNextDueDate'].forEach(key => {
                    if (updates[key] === undefined) result[key] = task[key];
                });
                if (updates.completionHistory === undefined) result.completionHistory = task.completionHistory;
            } else {
                const previousConfig = task.recurrenceConfig;
                delete result.recurrenceConfig;

                // Realinha a âncora de recorrência (dia da semana/mês) com a nova
                // data de vencimento, como se a tarefa tivesse sido criada com essa
                // data desde o início.
                if (dueDateChangedForRecurring) {
                    const newAnchor = new Date(updates.dueDate + 'T00:00:00');
                    result.anchorDate = updates.dueDate;
                    result.anchorDay = newAnchor.getDay();
                    result.anchorDayOfMonth = newAnchor.getDate();
                }

                if (window.RecurrenceManager) {
                    result = window.RecurrenceManager.initializeTaskRecurrenceData(result);
                }

                if (!result.recurrenceConfig && result.recurrenceType !== 'none') {
                    console.error('[TaskDataManager][BUG FIX] Falha ao reinicializar recorrência', {
                        taskId,
                        updates,
                        previousConfig
                    });

                    result.recurrenceConfig = previousConfig || {
                        type: result.recurrenceType,
                        skipWeekends: true,
                        anchor: {}
                    };
                }
            }

            updatedTask = result;
            return result;
        });

            if (!taskFound) {
            console.warn('[TaskDataManager] Tarefa não encontrada para atualização', taskId);
            return null;
        }

        StorageManager.save();

        if (shouldNotify) {
            EventBus.emit('task:updated', { taskId, updates, task: updatedTask });
        }

        console.log('[TaskDataManager] Tarefa atualizada com sucesso', taskId);
        return updatedTask;
    },

    deleteTask(taskId) {
        console.log('[TaskDataManager] Deletando tarefa', taskId);

        const taskIndex = TaskState.tasks.findIndex(t => t.id === taskId);

        if (taskIndex === -1) {
            console.warn('[TaskDataManager] Tarefa não encontrada para exclusão', taskId);
            return false;
        }

        const deletedTask = TaskState.tasks[taskIndex];
        TaskState.tasks.splice(taskIndex, 1);
        StorageManager.save();
        EventBus.emit('task:deleted', { taskId, task: deletedTask });

        console.log('[TaskDataManager] Tarefa deletada com sucesso', taskId);
        return true;
    },

    getTaskById(taskId) {
        return TaskState.tasks.find(t => t.id === taskId) || null;
    },

    getTasksByColumnType(columnType) {
        return TaskState.tasks.filter(t => t.columnType === columnType);
    },

    getAllTasks() {
        return [...TaskState.tasks];
    },

    updateTaskSortOrder(taskId, newSortOrder) {
        return this.updateTask(taskId, { sortOrder: newSortOrder }, false) !== null;
    },

    reorderTasksInColumn(columnType) {
        const tasksInColumn = this.getTasksByColumnType(columnType)
            .sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0));
        
        tasksInColumn.forEach((task, index) => {
            if (task.sortOrder !== index) {
                this.updateTask(task.id, { sortOrder: index }, false);
            }
        });
    },

    toggleTaskTag(taskId, tag) {
        const task = this.getTaskById(taskId);
        if (!task) return false;

        if (!task.tags) task.tags = [];

        const index = task.tags.indexOf(tag);
        if (index === -1) {
            task.tags.push(tag);
        } else {
            task.tags.splice(index, 1);
        }

        return this.updateTask(taskId, { tags: task.tags }, true) !== null;
    },

    loadTasksForCurrentProfile() {
        console.log('[TaskDataManager] Carregando tarefas do perfil', TaskState.currentProfile);

        const profileTasks = TaskState.profiles[TaskState.currentProfile] || [];

        TaskState.tasks = profileTasks.map(task => {
            let processedTask = {
                ...task,
                dueDate: task.dueDate || null,
                recurrenceType: task.recurrenceType || 'none',
                isInCompactView: task.minimized || task.isInCompactView || false,
                wasUserToggled: task.wasUserToggled || false,
                hasExplicitDate: task.hasExplicitDate !== undefined ? task.hasExplicitDate : true,
                tags: task.tags || [],
                completedForDueDate: task.completedForDueDate || null,
                completionState: task.completionState || (window.RecurrenceManager ? window.RecurrenceManager.COMPLETION_STATES.INCOMPLETE : 'incomplete'),
                shouldAutoReset: task.shouldAutoReset !== undefined ? task.shouldAutoReset : true
            };

            if (window.RecurrenceManager) {
                processedTask = window.RecurrenceManager.initializeTaskRecurrenceData(processedTask);
            }

            if (processedTask.recurrenceType !== 'none' && !processedTask.dueDate) {
                processedTask.dueDate = Utils.getTodayAsString();
            }

            return processedTask;
        });

        const activeTypes = Array.from(new Set(TaskState.tasks.map(task => task.columnType)));
        const preservedOrder = TaskState.columnTypeOrder.filter(type => activeTypes.includes(type));
        const newTypes = activeTypes.filter(type => !TaskState.columnTypeOrder.includes(type));
        TaskState.columnTypeOrder = [...preservedOrder, ...newTypes];

        StorageManager.save();

        console.log('[TaskDataManager] Tarefas carregadas:', TaskState.tasks.length);
    }
};

window.TaskDataManager = TaskDataManager;