// js/taskLogic.js
// ===== TASK BUSINESS LOGIC =====
const TaskBusinessLogic = {
    toggleTaskCompletion(taskId) {
        if (!taskId) {
            console.error('[TaskBusinessLogic] ID da tarefa inválido');
            NotificationSystem.show('❌ Erro: ID inválido', 2000);
            return;
        }
        console.log('[TaskBusinessLogic] Alternando completude da tarefa', taskId);
        try {
            const task = TaskDataManager.getTaskById(taskId);
            if (!task || typeof task.isCompleted === 'undefined') {
                console.error('[TaskBusinessLogic] Tarefa não encontrada ou inválida', taskId);
                NotificationSystem.show('❌ Erro: Tarefa não encontrada', 2000);
                return;
            }
            if (InteractionState.pendingMoveTimeoutsByTask[taskId]) {
                clearTimeout(InteractionState.pendingMoveTimeoutsByTask[taskId]);
                delete InteractionState.pendingMoveTimeoutsByTask[taskId];
            }
            const now = Date.now();
            const lastTime = InteractionState.quickUndoTimestamps.tasks[taskId] || 0;
            const isQuickUndo = (now - lastTime) < QUICK_UNDO_WINDOW;
            const newIsCompleted = !task.isCompleted;
            const currentSubtasks = task.subtasks || [];
            const updatedSubtasks = currentSubtasks.map(subtask => ({
                ...subtask,
                isCompleted: newIsCompleted
            }));
            let updates = { subtasks: updatedSubtasks };
            if (newIsCompleted) {
                console.log('[TaskBusinessLogic] Completando tarefa', taskId);
                const completionUpdates = RecurrenceManager.markTaskAsCompleted(task);
                Object.assign(updates, completionUpdates);
                updates.isInCompactView = true;
                updates.wasUserToggled = true;
            } else {
                console.log('[TaskBusinessLogic] Descompletando tarefa', taskId, 'quick undo:', isQuickUndo);
                const uncompletionUpdates = RecurrenceManager.markTaskAsIncomplete(task, null, isQuickUndo);
                Object.assign(updates, uncompletionUpdates);
                updates.isInCompactView = task.wasUserToggled ? task.isInCompactView : false;
                updates.wasUserToggled = true;
            }
            const previousSnapshot = JSON.parse(JSON.stringify(task));
            UndoManager.push({
                label: newIsCompleted ? 'Marcar como concluída' : 'Desmarcar como concluída',
                undo: () => {
                    const index = TaskState.tasks.findIndex(t => t.id === taskId);
                    const restored = JSON.parse(JSON.stringify(previousSnapshot));
                    if (index >= 0) {
                        TaskState.tasks[index] = restored;
                    } else {
                        TaskState.tasks.push(restored);
                    }
                    StorageManager.save(true);
                    EventBus.emit('render:required');
                }
            });
            const updatedTask = TaskDataManager.updateTask(taskId, updates, false);
            if (!updatedTask) throw new Error('Falha ao atualizar tarefa');
            RecurrenceManager.initializeTaskRecurrenceData(updatedTask);
            InteractionState.quickUndoTimestamps.tasks[taskId] = now;
            StorageManager.save();
            EventBus.emit('task:toggled', { taskId, isCompleted: newIsCompleted });
            // ** CORREÇÃO DO BUG: emite render:required imediatamente **
            EventBus.emit('render:required');
            // Também atualiza visual da tarefa
            RecurrenceManager.updateTaskVisualDisplay(taskId);
            if (newIsCompleted) {
                setTimeout(() => {
                    const currentTask = TaskDataManager.getTaskById(taskId);
                    if (currentTask && currentTask.isCompleted) {
                        this.moveCompletedTaskToBottom(taskId);
                        EventBus.emit('render:required');
                    }
                }, 4000);
            }
        } catch (error) {
            console.error('[TaskBusinessLogic] Erro ao alternar tarefa:', error);
            NotificationSystem.show('❌ Erro ao alternar tarefa', 3000);
            setTimeout(() => Renderer.renderCompleteInterface(), 100);
        }
    },

    moveCompletedTaskToBottom(taskId) {
        console.log('[TaskBusinessLogic] Movendo tarefa para o final', taskId);
        const task = TaskDataManager.getTaskById(taskId);
        if (!task || !task.isCompleted) {
            console.warn('[TaskBusinessLogic] Tarefa não está completa, não pode mover', taskId);
            return;
        }
        const typeTasks = TaskDataManager.getTasksByColumnType(task.columnType);
        const incomplete = typeTasks.filter(t => !t.isCompleted);
        const completed = typeTasks.filter(t => t.isCompleted);
        let newOrder = 0;
        incomplete.forEach(t => TaskDataManager.updateTaskSortOrder(t.id, newOrder++));
        completed.forEach(t => TaskDataManager.updateTaskSortOrder(t.id, newOrder++));
        setTimeout(() => {
            const element = document.querySelector(`[data-task-id="${taskId}"]`);
            if (element) {
                element.classList.add('task-moving');
                setTimeout(() => element.classList.remove('task-moving'), 500);
            }
        }, 10);
        StorageManager.save();
        console.log('[TaskBusinessLogic] Tarefa movida com sucesso');
    },

    duplicateTask(taskId) {
        console.log('[TaskBusinessLogic] Duplicando tarefa', taskId);
        const originalTask = TaskDataManager.getTaskById(taskId);
        if (!originalTask || !originalTask.id) {
            console.error('[TaskBusinessLogic] Tarefa não encontrada', taskId);
            NotificationSystem.show('❌ Erro: Tarefa não encontrada', 3000);
            return null;
        }
        try {
            const safeSubtasks = (originalTask.subtasks || []).map(subtask => ({
                id: Date.now() + Math.random(),
                text: subtask.text || 'Novo subitem',
                isCompleted: false,
                isLink: subtask.isLink || false,
                url: subtask.url || ''
            }));
            const taskData = {
                title: (originalTask.title || 'Nova Tarefa') + ' (Cópia)',
                columnType: originalTask.columnType || 'Geral',
                cardColor: originalTask.cardColor || '#313a45',
                subtasks: safeSubtasks,
                dueDate: originalTask.dueDate || null,
                recurrenceType: originalTask.recurrenceType || 'none',
                description: originalTask.description || '',
                tags: Array.isArray(originalTask.tags) ? [...originalTask.tags] : []
            };
            const duplicatedTask = TaskDataManager.createTask(taskData);
            if (!duplicatedTask) throw new Error('Falha ao criar tarefa duplicada');
            EventBus.emit('task:duplicated', { originalId: taskId, duplicatedTask });
            NotificationSystem.show(
                `📋 Tarefa duplicada com sucesso`,
                2000,
                {
                    label: 'Desfazer',
                    onclick: `TaskBusinessLogic.deleteTaskWithConfirmation(${duplicatedTask.id})`
                }
            );
            EventBus.emit('render:required');
            console.log('[TaskBusinessLogic] Tarefa duplicada com sucesso', { original: taskId, duplicated: duplicatedTask.id });
            return duplicatedTask;
        } catch (error) {
            console.error('[TaskBusinessLogic] Erro ao duplicar tarefa:', error);
            NotificationSystem.show('❌ Erro ao duplicar tarefa', 3000);
            return null;
        }
    },

    async uncheckAllCompletedTasksInColumn(columnType) {
        console.log('[TaskBusinessLogic] Descompletando tarefas da coluna', columnType);
        const completedTasks = TaskState.tasks.filter(task => task.columnType === columnType && task.isCompleted);
        if (completedTasks.length === 0) {
            NotificationSystem.show('Nenhuma tarefa completa neste tipo');
            return;
        }
        const recurringTasks = completedTasks.filter(task => task.recurrenceType !== 'none');
        const nonRecurringTasks = completedTasks.filter(task => task.recurrenceType === 'none');
        let results = { tasksAdvanced: [], tasksKeptDate: [], updates: [] };
        if (recurringTasks.length > 0) {
            const recurrenceResults = RecurrenceManager.markMultipleTasksAsIncomplete(recurringTasks);
            results = recurrenceResults;
        }
        nonRecurringTasks.forEach(task => {
            const updates = {
                isCompleted: false,
                completionState: RecurrenceManager.COMPLETION_STATES.INCOMPLETE,
                lockUntilDate: null,
                completedForDueDate: null,
                lastCompletedDate: null,
                isInCompactView: false,
                wasUserToggled: true
            };
            results.updates.push({ taskId: task.id, updates });
        });
        if (results.tasksAdvanced.length > 0 || results.tasksKeptDate.length > 0 || nonRecurringTasks.length > 0) {
            let message = '<div class="space-y-2">';
            if (results.tasksAdvanced.length > 0) {
                message += `<div class="bg-blue-900/30 border border-blue-500 rounded p-2">`;
                message += `<div class="font-bold text-blue-300 mb-1">🔄 ${results.tasksAdvanced.length} tarefa(s) recorrente(s) avançarão para próxima data:</div>`;
                results.tasksAdvanced.slice(0, 3).forEach(t => {
                    message += `<div class="text-xs text-slate-300">• ${Utils.sanitizeHtmlForDisplay(t.title)}: ${t.oldDate} → ${t.newDate}</div>`;
                });
                if (results.tasksAdvanced.length > 3) {
                    message += `<div class="text-xs text-slate-400 mt-1">...e mais ${results.tasksAdvanced.length - 3}</div>`;
                }
                message += `</div>`;
            }
            if (results.tasksKeptDate.length > 0) {
                message += `<div class="bg-yellow-900/30 border border-yellow-500 rounded p-2">`;
                message += `<div class="font-bold text-yellow-300 mb-1">🔒 ${results.tasksKeptDate.length} tarefa(s) recorrente(s) manterão data atual:</div>`;
                results.tasksKeptDate.slice(0, 3).forEach(t => {
                    message += `<div class="text-xs text-slate-300">• ${Utils.sanitizeHtmlForDisplay(t.title)}: ${t.dueDate}</div>`;
                });
                if (results.tasksKeptDate.length > 3) {
                    message += `<div class="text-xs text-slate-400 mt-1">...e mais ${results.tasksKeptDate.length - 3}</div>`;
                }
                message += `</div>`;
            }
            if (nonRecurringTasks.length > 0) {
                message += `<div class="bg-green-900/30 border border-green-500 rounded p-2">`;
                message += `<div class="font-bold text-green-300 mb-1">📝 ${nonRecurringTasks.length} tarefa(s) não recorrente(s) serão descompletadas:</div>`;
                nonRecurringTasks.slice(0, 3).forEach(t => {
                    message += `<div class="text-xs text-slate-300">• ${Utils.sanitizeHtmlForDisplay(t.title)}</div>`;
                });
                if (nonRecurringTasks.length > 3) {
                    message += `<div class="text-xs text-slate-400 mt-1">...e mais ${nonRecurringTasks.length - 3}</div>`;
                }
                message += `</div>`;
            }
            message += '</div>';
            const confirmed = await ModalManager.createModal('Descompletar Tarefas', message, [
                { text: 'Cancelar', primary: false, action: () => null },
                { text: 'Confirmar', primary: true, action: () => true }
            ]);
            if (!confirmed) {
                console.log('[TaskBusinessLogic] Operação cancelada pelo usuário');
                return;
            }
        }
        results.updates.forEach(({ taskId, updates }) => {
            TaskDataManager.updateTask(taskId, updates, false);
        });
        StorageManager.save();
        EventBus.emit('render:required');
        const totalUpdated = results.updates.length;
        NotificationSystem.show(`✅ ${totalUpdated} tarefa(s) descompletada(s)`, 3000);
        console.log(`[TaskBusinessLogic] ${totalUpdated} tarefas descompletadas na coluna "${columnType}"`);
    },

    async quickCreateTask() {
        const title = await ModalManager.prompt('Nova Tarefa Rápida', 'Título da tarefa', '');
        if (!title || !title.trim()) return;
        const types = [...new Set(TaskState.tasks.map(task => task.columnType))];
        let columnType = types[0] || 'Geral';
        if (types.length > 1) {
            const selectedType = await ModalManager.prompt(
                'Nova Tarefa Rápida',
                `Tipo da tarefa (deixe em branco para usar "${columnType}")`,
                ''
            );
            if (selectedType && selectedType.trim()) {
                columnType = selectedType.trim();
            }
        }
        const taskData = {
            title: title.trim(),
            columnType,
            cardColor: '#313a45',
            subtasks: [],
            dueDate: null,
            recurrenceType: 'none',
            description: '',
            tags: []
        };
        TaskDataManager.createTask(taskData);
        EventBus.emit('render:required');
    },

    async deleteTaskWithConfirmation(taskId) {
        const confirmed = await ModalManager.confirm('Confirmação', 'Deseja realmente excluir esta tarefa?');
        if (!confirmed) return;
        const task = TaskDataManager.getTaskById(taskId);
        const taskIndex = task ? TaskState.tasks.findIndex(t => t.id === taskId) : -1;
        if (task) {
            UndoManager.push({
                label: 'Excluir tarefa',
                undo: () => {
                    if (taskIndex >= 0) {
                        TaskState.tasks.splice(taskIndex, 0, JSON.parse(JSON.stringify(task)));
                    } else {
                        TaskState.tasks.push(JSON.parse(JSON.stringify(task)));
                    }
                    StorageManager.save(true);
                    EventBus.emit('render:required');
                }
            });
        }
        const success = TaskDataManager.deleteTask(taskId);
        if (success) {
            EventBus.emit('render:required');
            NotificationSystem.show('✅ Tarefa excluída com sucesso');
        }
    },

    toggleTaskAutoReset(taskId) {
        const task = TaskDataManager.getTaskById(taskId);
        if (!task || task.recurrenceType === 'none') return;
        const newValue = !task.shouldAutoReset;
        TaskDataManager.updateTask(taskId, { shouldAutoReset: newValue });
        NotificationSystem.show(
            newValue ? `🔄 Auto-reset ativado para "${task.title}"` : `⏸️ Auto-reset desativado para "${task.title}"`,
            2000
        );
        EventBus.emit('render:required');
    },

    getOverdueTasksAcrossProfiles() {
        const overdue = [];
        for (const profile in TaskState.profiles) {
            (TaskState.profiles[profile] || []).forEach(task => {
                if (!task.isCompleted && task.dueDate && Utils.isDateOverdue(task.dueDate)) {
                    overdue.push({ ...task, __profile: profile });
                }
            });
        }
        return overdue;
    },

    getDueTodayTasksAcrossProfiles() {
        const dueToday = [];
        for (const profile in TaskState.profiles) {
            (TaskState.profiles[profile] || []).forEach(task => {
                if (!task.isCompleted && task.dueDate && Utils.isDateDueToday(task.dueDate)) {
                    dueToday.push({ ...task, __profile: profile });
                }
            });
        }
        return dueToday;
    },

    getGeneralStatistics() {
        const completed = TaskState.tasks.filter(task => task.isCompleted).length;
        return {
            total: TaskState.tasks.length,
            completed,
            percentage: TaskState.tasks.length > 0 ? Math.round((completed / TaskState.tasks.length) * 100) : 0
        };
    },

    async showTaskCompletionHistory(taskId) {
        const task = TaskDataManager.getTaskById(taskId);
        if (!task || task.recurrenceType === 'none') {
            await ModalManager.alert('Histórico', 'Esta tarefa não possui histórico de recorrência.');
            return;
        }
        const stats = RecurrenceManager.getTaskRecurrenceStatistics(task);
        const history = task.completionHistory || [];
        let content = '<div class="space-y-3">';
        content += '<div class="bg-slate-700/50 rounded-lg p-3">';
        content += '<div class="text-sm font-bold text-slate-300 mb-2">📊 Estatísticas</div>';
        content += `<div class="text-xs text-slate-400">Total de completudes: ${stats.totalCompletions}</div>`;
        content += `<div class="text-xs text-slate-400">Completadas antecipadamente: ${stats.anticipatedCompletions}</div>`;
        content += `<div class="text-xs text-slate-400">Completadas no prazo: ${stats.onTimeCompletions}</div>`;
        if (stats.averageDaysEarly > 0) {
            content += `<div class="text-xs text-slate-400">Média de antecipação: ${stats.averageDaysEarly} dias</div>`;
        }
        content += '</div>';
        if (history.length > 0) {
            content += '<div class="bg-slate-700/50 rounded-lg p-3">';
            content += '<div class="text-sm font-bold text-slate-300 mb-2">📅 Histórico Recente</div>';
            content += '<div class="space-y-1 max-h-48 overflow-y-auto scroll-dark">';
            history.slice().reverse().slice(0, 10).forEach((entry) => {
                const icon = entry.wasAnticipated ? '⚡' : '✅';
                const anticipationText = entry.wasAnticipated ? ` (${entry.daysEarly} dia${entry.daysEarly > 1 ? 's' : ''} antes)` : '';
                content += `<div class="text-xs text-slate-300 py-1 border-b border-slate-600">`;
                content += `${icon} Ciclo ${entry.cycleNumber}: ${entry.completedAt}${anticipationText}`;
                content += `</div>`;
            });
            if (history.length > 10) {
                content += `<div class="text-xs text-slate-500 text-center mt-2">...e mais ${history.length - 10} registros</div>`;
            }
            content += '</div></div>';
        }
        content += '</div>';
        await ModalManager.createModal(`📋 ${task.title}`, content, [{ text: 'Fechar', primary: true, action: () => true }]);
    }
};

// ===== TASK VIEW MANAGER =====
const TaskViewManager = {
    TAG_FILTER_MODES: { AND: 'AND', OR: 'OR' },

    toggleTaskCompactView(taskId) {
        const task = TaskDataManager.getTaskById(taskId);
        if (!task) return;
        const newCompactState = !task.isInCompactView;
        TaskDataManager.updateTask(taskId, { isInCompactView: newCompactState, wasUserToggled: true }, false);
        StorageManager.save();
        EventBus.emit('render:required');
    },

    toggleCompactViewForColumn(columnType) {
        const newGlobalState = !UIState.isCompactViewByColumn[columnType];
        UIState.isCompactViewByColumn[columnType] = newGlobalState;
        const tasksInColumn = TaskDataManager.getTasksByColumnType(columnType);
        tasksInColumn.forEach(task => {
            TaskDataManager.updateTask(task.id, { isInCompactView: newGlobalState, wasUserToggled: false }, false);
        });
        StorageManager.save();
        EventBus.emit('render:required');
    },

    toggleColumnCollapsedState(columnType) {
        console.log(`[TaskViewManager] 🔄 Alternando estado de colapso: ${columnType}`);
        const wasCollapsed = UIState.collapsedColumnsByType[columnType] || false;
        UIState.collapsedColumnsByType[columnType] = !wasCollapsed;
        StorageManager.save();
        requestAnimationFrame(() => EventBus.emit('render:required'));
    },

    getSortedTasksForColumn(columnType, activeTagFilters = []) {
        let tasks = TaskDataManager.getTasksByColumnType(columnType);

        const searchText = (FilterState.searchQuery || '').trim().toLowerCase();
        if (searchText) {
            tasks = tasks.filter(task => SearchSystem.taskMatches(task, searchText));
        }

        if (FilterState.dateFilter) {
            tasks = tasks.filter(task => SearchSystem.matchesDate(task, FilterState.dateFilter));
        }

        if (activeTagFilters && Array.isArray(activeTagFilters) && activeTagFilters.length > 0) {
            const filterMode = AppSettings.tagFilterMode || this.TAG_FILTER_MODES.OR;
            tasks = tasks.filter(task => {
                if (!task || !task.tags || !Array.isArray(task.tags)) return false;
                const validTags = task.tags.filter(tag => tag && typeof tag === 'string');
                let shouldShow = false;
                switch (filterMode) {
                    case this.TAG_FILTER_MODES.AND:
                        shouldShow = activeTagFilters.every(selectedTag => validTags.includes(selectedTag));
                        break;
                    default:
                        shouldShow = activeTagFilters.some(selectedTag => validTags.includes(selectedTag));
                        break;
                }
                return shouldShow;
            });
        }
        tasks.sort((a, b) => {
            const getPriority = (task) => {
                if (task.isCompleted) return 3;
                const visualStatus = RecurrenceManager.getTaskVisualStatus(task);
                if (visualStatus.overdue) return 0;
                if (visualStatus.dueToday) return 1;
                return 2;
            };
            const priorityA = getPriority(a);
            const priorityB = getPriority(b);
            if (priorityA !== priorityB) return priorityA - priorityB;
            return (a.sortOrder || 0) - (b.sortOrder || 0);
        });
        return tasks;
    },

    toggleTagFilterMode() {
        const currentMode = AppSettings.tagFilterMode || this.TAG_FILTER_MODES.OR;
        const newMode = currentMode === this.TAG_FILTER_MODES.OR ? this.TAG_FILTER_MODES.AND : this.TAG_FILTER_MODES.OR;
        AppSettings.tagFilterMode = newMode;
        StorageManager.save();
        NotificationSystem.show(
            `🏷️ Filtro alterado para: ${newMode === this.TAG_FILTER_MODES.AND ? 'TODAS as tags' : 'QUALQUER tag'}`,
            2000
        );
        EventBus.emit('render:required');
    },

    getCurrentFilterMode() {
        return AppSettings.tagFilterMode || this.TAG_FILTER_MODES.OR;
    },

    getFilterModeDescription() {
        const mode = this.getCurrentFilterMode();
        return mode === this.TAG_FILTER_MODES.AND ?
            'Mostrar tarefas com TODAS as tags selecionadas' :
            'Mostrar tarefas com QUALQUER tag selecionada';
    }
};

// ===== SUBTASK MANAGER =====
const SubtaskManager = {
    async createSubtask(taskId) {
        const text = await ModalManager.prompt('Novo Subitem', 'Nome do subitem', '');
        if (!text || !text.trim()) return;
        TaskState.tasks = TaskState.tasks.map(task =>
            task.id === taskId ? Object.assign({}, task, {
                subtasks: (task.subtasks || []).concat([{
                    id: Date.now(),
                    text: text.trim(),
                    isCompleted: false,
                    isLink: false,
                    url: ''
                }])
            }) : task
        );
        StorageManager.save();
        EventBus.emit('subtask:added', { taskId, text: text.trim() });
        EventBus.emit('render:required');
    },

    toggleSubtaskCompletion(taskId, subtaskId) {
        const now = Date.now();
        const key = `${taskId}-${subtaskId}`;
        const lastTime = InteractionState.quickUndoTimestamps.subtasks[key] || 0;
        const isQuickUndo = (now - lastTime) < QUICK_UNDO_WINDOW;
        const task = TaskDataManager.getTaskById(taskId);
        if (!task) return;
        const updatedSubtasks = task.subtasks.map(subtask =>
            subtask.id === subtaskId ? { ...subtask, isCompleted: !subtask.isCompleted } : subtask
        );
        const allCompleted = updatedSubtasks.length > 0 && updatedSubtasks.every(subtask => subtask.isCompleted);
        const anyIncomplete = updatedSubtasks.some(subtask => !subtask.isCompleted);
        if (allCompleted && !task.isCompleted) {
            const completionUpdates = RecurrenceManager.markTaskAsCompleted(task);
            const updates = { subtasks: updatedSubtasks, ...completionUpdates, isInCompactView: true, wasUserToggled: true };
            TaskDataManager.updateTask(taskId, updates, false);
        } else if (anyIncomplete && task.isCompleted) {
            const uncompletionUpdates = RecurrenceManager.markTaskAsIncomplete(task, null, isQuickUndo);
            const updates = { subtasks: updatedSubtasks, ...uncompletionUpdates, wasUserToggled: true };
            TaskDataManager.updateTask(taskId, updates, false);
            InteractionState.quickUndoTimestamps.subtasks[key] = now;
        } else {
            TaskDataManager.updateTask(taskId, { subtasks: updatedSubtasks }, false);
        }
        StorageManager.save();
        EventBus.emit('subtask:toggled', { taskId, subtaskId });
        EventBus.emit('render:required');
    },

    async deleteSubtask(taskId, subtaskId) {
        const confirmed = await ModalManager.confirm('Confirmação', 'Deseja realmente excluir este subitem?');
        if (!confirmed) return;
        TaskState.tasks = TaskState.tasks.map(task =>
            task.id === taskId ? Object.assign({}, task, {
                subtasks: task.subtasks.filter(subtask => subtask.id !== subtaskId)
            }) : task
        );
        StorageManager.save();
        EventBus.emit('subtask:deleted', { taskId, subtaskId });
        EventBus.emit('render:required');
    },

    toggleSubtaskAsLink(taskId, subtaskId) {
        TaskState.tasks = TaskState.tasks.map(task => {
            if (task.id !== taskId) return task;
            return Object.assign({}, task, {
                subtasks: task.subtasks.map(subtask => {
                    if (subtask.id !== subtaskId) return subtask;
                    const newIsLink = !subtask.isLink;
                    if (newIsLink && !subtask.url) {
                        ModalManager.prompt('URL do Link', 'URL do link', subtask.text).then(urlInput => {
                            if (!urlInput) return;
                            TaskState.tasks = TaskState.tasks.map(t =>
                                t.id === taskId ? Object.assign({}, t, {
                                    subtasks: t.subtasks.map(s =>
                                        s.id === subtaskId ? Object.assign({}, s, {
                                            isLink: newIsLink,
                                            url: urlInput.trim()
                                        }) : s
                                    )
                                }) : t
                            );
                            StorageManager.save();
                            EventBus.emit('render:required');
                        });
                        return subtask;
                    }
                    return Object.assign({}, subtask, { isLink: newIsLink });
                })
            });
        });
        StorageManager.save();
        EventBus.emit('render:required');
    },

    async updateSubtaskText(taskId, subtaskId) {
        const task = TaskState.tasks.find(task => task.id === taskId);
        if (!task) return;
        const subtask = task.subtasks.find(subtask => subtask.id === subtaskId);
        const newText = await ModalManager.prompt('Editar Subitem', 'Nome do subitem', subtask.text);
        if (newText === null) return;
        const trimmed = newText.trim();
        if (!trimmed) return;
        TaskState.tasks = TaskState.tasks.map(task =>
            task.id === taskId ? Object.assign({}, task, {
                subtasks: task.subtasks.map(subtask =>
                    subtask.id === subtaskId ? Object.assign({}, subtask, { text: trimmed }) : subtask
                )
            }) : task
        );
        StorageManager.save();
        EventBus.emit('subtask:edited', { taskId, subtaskId, text: trimmed });
        EventBus.emit('render:required');
    },

    async updateSubtaskUrl(taskId, subtaskId) {
        const task = TaskState.tasks.find(task => task.id === taskId);
        if (!task) return;
        const subtask = task.subtasks.find(subtask => subtask.id === subtaskId);
        if (!subtask || !subtask.isLink) return;
        const currentUrl = subtask.url || subtask.text;
        const newUrl = await ModalManager.prompt('Editar URL', 'URL do link', currentUrl);
        if (newUrl === null) return;
        const trimmed = newUrl.trim();
        if (!trimmed) return;
        TaskState.tasks = TaskState.tasks.map(task =>
            task.id === taskId ? Object.assign({}, task, {
                subtasks: task.subtasks.map(subtask =>
                    subtask.id === subtaskId ? Object.assign({}, subtask, { url: trimmed }) : subtask
                )
            }) : task
        );
        StorageManager.save();
        EventBus.emit('subtask:edited', { taskId, subtaskId, url: trimmed });
        EventBus.emit('render:required');
    }
};

window.TaskBusinessLogic = TaskBusinessLogic;
window.TaskViewManager = TaskViewManager;
window.SubtaskManager = SubtaskManager;