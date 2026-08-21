// js/recurrence.js
// ===== RECURRENCE MANAGER ROBUSTO - VERSÃO 2.0 =====
const RecurrenceManager = {
    COMPLETION_STATES: {
        INCOMPLETE: 'incomplete',
        COMPLETED_LOCKED: 'completed_locked',
        COMPLETED_UNLOCKED: 'completed_unlocked',
        READY_FOR_CYCLE: 'ready_for_cycle'
    },

    MONTHLY_BEHAVIORS: {
        LAST_DAY: 'last-day',
        NEAREST: 'nearest',
        FIXED: 'fixed',
        SAME_WEEK_DAY: 'same-week-day'
    },

    _statusCache: new Map(),
    _cacheTimeout: null,

    initializeTaskRecurrenceData(task) {
        if (!task.recurrenceType || task.recurrenceType === 'none') {
            return this._ensureBasicFields(task);
        }

        let processedTask = { ...task };
        processedTask = this._ensureBasicFields(processedTask);

        if (!processedTask.recurrenceConfig) {
            processedTask.recurrenceConfig = this._createRecurrenceConfig(processedTask);
        }

        if (!processedTask.completionHistory) {
            processedTask.completionHistory = [];
        }

        if (!processedTask.completionState) {
            processedTask.completionState = processedTask.isCompleted ?
                this.COMPLETION_STATES.COMPLETED_UNLOCKED :
                this.COMPLETION_STATES.INCOMPLETE;
        }

        if (processedTask.hasExplicitDate && processedTask.dueDate) {
            processedTask.expectedNextDueDate = this.calculateNextDueDate(processedTask, processedTask.dueDate);
        }

        if (processedTask.recurrenceConfig.skipWeekends && processedTask.dueDate) {
            const dueDate = new Date(processedTask.dueDate + 'T00:00:00');
            if (!this._isBusinessDay(dueDate)) {
                processedTask.dueDate = this._getNextBusinessDay(processedTask.dueDate, 0);
            }
        }

        return processedTask;
    },

    _ensureBasicFields(task) {
        return {
            ...task,
            isCompleted: task.isCompleted || false,
            completionState: task.completionState || this.COMPLETION_STATES.INCOMPLETE,
            completionHistory: task.completionHistory || [],
            lockUntilDate: task.lockUntilDate || null,
            completedForDueDate: task.completedForDueDate || null,
            lastCompletedDate: task.lastCompletedDate || null,
            expectedNextDueDate: task.expectedNextDueDate || null,
            hasExplicitDate: task.hasExplicitDate !== undefined ? task.hasExplicitDate : true,
            shouldAutoReset: task.shouldAutoReset !== undefined ? task.shouldAutoReset : false
        };
    },

    _createRecurrenceConfig(task) {
        const config = {
            type: task.recurrenceType || 'none',
            skipWeekends: true,
            anchor: {}
        };

        if (task.anchorDate) {
            config.anchor.anchorDate = task.anchorDate;
        }

        if (task.dueDate) {
            const dueDate = new Date(task.dueDate + 'T00:00:00');

            switch (task.recurrenceType) {
                case 'weekly':
                case 'biweekly':
                    config.anchor.dayOfWeek = task.anchorDay !== undefined ? task.anchorDay : dueDate.getDay();
                    config.anchor.anchorDate = task.anchorDate || task.dueDate;
                    console.log(`📌 Âncora ${task.recurrenceType} salva: ${config.anchor.anchorDate} (${config.anchor.dayOfWeek})`);
                    break;

                case 'monthly':
                    const dayOfMonth = task.anchorDayOfMonth !== undefined ? task.anchorDayOfMonth : dueDate.getDate();
                    config.anchor.dayOfMonth = dayOfMonth;

                    if (dayOfMonth >= 29) {
                        config.anchor.behavior = dayOfMonth === 31 ?
                            this.MONTHLY_BEHAVIORS.LAST_DAY :
                            this.MONTHLY_BEHAVIORS.NEAREST;
                    } else {
                        config.anchor.behavior = this.MONTHLY_BEHAVIORS.FIXED;
                    }
                    break;

                case 'daily':
                default:
                    break;
            }
        }

        return config;
    },

    markTaskAsCompleted(task, completionDate = null) {
        const today = completionDate || Utils.getTodayAsString();
        const updates = {
            isCompleted: true,
            lastCompletedDate: today,
            completedForDueDate: task.dueDate
        };

        if (task.recurrenceType === 'none') {
            updates.completionState = this.COMPLETION_STATES.COMPLETED_UNLOCKED;
            return updates;
        }

        let baseDate;
        const isLate = task.dueDate && today > task.dueDate;
        
        if (isLate) {
            baseDate = today;
            console.log(`⏰ Tarefa atrasada completada. Calculando a partir de HOJE (${today})`);
        } else {
            baseDate = task.dueDate;
            console.log(`✅ Tarefa completada no prazo. Calculando a partir do vencimento (${task.dueDate})`);
        }

        if (task.hasExplicitDate && baseDate) {
            updates.expectedNextDueDate = this.calculateNextDueDate(task, baseDate);
            console.log(`📅 Próxima data calculada AO COMPLETAR: ${updates.expectedNextDueDate}`);
        }

        const anticipationDays = isLate ? 0 : this._calculateDaysUntilDue(task.dueDate, today);

        if (anticipationDays > 0) {
            updates.completionState = this.COMPLETION_STATES.COMPLETED_LOCKED;
            updates.lockUntilDate = task.dueDate;
            console.log(`🔒 Tarefa completada ${anticipationDays} dia(s) antes. Travada até ${task.dueDate}`);
        } else {
            updates.completionState = this.COMPLETION_STATES.COMPLETED_UNLOCKED;
            updates.lockUntilDate = null;
            console.log(`✅ Tarefa completada ${isLate ? 'atrasada' : 'no prazo'}. Pronta para auto-reset.`);
        }

        const historyEntry = {
            completedAt: today,
            completedForDue: task.dueDate,
            wasAnticipated: anticipationDays > 0,
            daysEarly: Math.max(0, anticipationDays),
            wasLate: isLate,
            daysLate: isLate ? this._calculateDaysUntilDue(today, task.dueDate) : 0,
            cycleNumber: (task.completionHistory?.length || 0) + 1
        };

        updates.completionHistory = [...(task.completionHistory || []), historyEntry];

        if (task.recurrenceType !== 'none' && task.hasExplicitDate && !updates.expectedNextDueDate) {
            const baseDate = isLate ? today : task.dueDate;
            updates.expectedNextDueDate = this.calculateNextDueDate(task, baseDate);
            console.log(`🔄 [Backup] Calculando expectedNextDueDate: ${updates.expectedNextDueDate}`);
        }

        return updates;
    },

    markTaskAsIncomplete(task, uncompletionDate = null, isQuickUndo = false) {
        const today = uncompletionDate || Utils.getTodayAsString();
        console.log(`[RecurrenceManager] Descompletando tarefa: ${task.title}`);
        
        const updates = {
            isCompleted: false,
            subtasks: (task.subtasks || []).map(subtask => ({
                ...subtask,
                isCompleted: false
            }))
        };

        if (task.recurrenceType === 'none') {
            updates.completionState = this.COMPLETION_STATES.INCOMPLETE;
            updates.lockUntilDate = null;
            updates.completedForDueDate = null;
            updates.lastCompletedDate = null;
            return updates;
        }

        if (isQuickUndo) {
            updates.completionState = this.COMPLETION_STATES.INCOMPLETE;
            updates.dueDate = task.completedForDueDate || task.dueDate;
            updates.lockUntilDate = null;
            updates.completedForDueDate = null;
            updates.lastCompletedDate = null;

            if (task.completionHistory && task.completionHistory.length > 0) {
                updates.completionHistory = task.completionHistory.slice(0, -1);
            }

            console.log(`⏪ Quick Undo: Restaurando estado anterior (data: ${updates.dueDate})`);
            return updates;
        }

        const currentState = task.completionState || this.COMPLETION_STATES.COMPLETED_UNLOCKED;

        switch (currentState) {
            case this.COMPLETION_STATES.COMPLETED_LOCKED:
                updates.completionState = this.COMPLETION_STATES.INCOMPLETE;
                updates.dueDate = task.completedForDueDate || task.dueDate;
                updates.lockUntilDate = null;
                updates.completedForDueDate = null;
                updates.lastCompletedDate = null;
                console.log(`🔓 Descompletando tarefa travada. Mantendo data original: ${updates.dueDate}`);
                break;

            case this.COMPLETION_STATES.COMPLETED_UNLOCKED:
            case this.COMPLETION_STATES.READY_FOR_CYCLE:
                updates.completionState = this.COMPLETION_STATES.INCOMPLETE;
                updates.lockUntilDate = null;
                updates.completedForDueDate = null;
                updates.lastCompletedDate = null;

                if (task.hasExplicitDate) {
                    if (task.expectedNextDueDate) {
                        updates.dueDate = task.expectedNextDueDate;
                    } else {
                        let baseDate = task.lastCompletedDate || today;
                        updates.dueDate = this.calculateNextDueDate(task, baseDate);
                    }
                    
                    updates.expectedNextDueDate = this.calculateNextDueDate(
                        { ...task, dueDate: updates.dueDate }, 
                        updates.dueDate
                    );
                }
                break;

            default:
                updates.completionState = this.COMPLETION_STATES.INCOMPLETE;
                updates.lockUntilDate = null;
                updates.completedForDueDate = null;
                updates.lastCompletedDate = null;

                if (task.hasExplicitDate) {
                    if (task.expectedNextDueDate) {
                        updates.dueDate = task.expectedNextDueDate;
                    } else {
                        const baseDate = task.lastCompletedDate || task.dueDate || today;
                        updates.dueDate = this.calculateNextDueDate(task, baseDate);
                    }
                    
                    updates.expectedNextDueDate = this.calculateNextDueDate(
                        { ...task, dueDate: updates.dueDate }, 
                        updates.dueDate
                    );
                }
        }

        return updates;
    },

    markMultipleTasksAsIncomplete(tasks) {
        const today = Utils.getTodayAsString();
        const results = {
            tasksAdvanced: [],
            tasksKeptDate: [],
            updates: []
        };

        tasks.forEach(task => {
            if (task.recurrenceType === 'none') {
                const updates = {
                    isCompleted: false,
                    completionState: this.COMPLETION_STATES.INCOMPLETE,
                    lockUntilDate: null,
                    completedForDueDate: null,
                    lastCompletedDate: null
                };
                results.updates.push({ taskId: task.id, updates });
                return;
            }

            const currentState = task.completionState || this.COMPLETION_STATES.COMPLETED_UNLOCKED;

            if (currentState === this.COMPLETION_STATES.COMPLETED_LOCKED) {
                const updates = this.markTaskAsIncomplete(task, today, false);
                results.tasksKeptDate.push({
                    id: task.id,
                    title: task.title,
                    dueDate: task.dueDate
                });
                results.updates.push({ taskId: task.id, updates });
            } else {
                const updates = this.markTaskAsIncomplete(task, today, false);
                results.tasksAdvanced.push({
                    id: task.id,
                    title: task.title,
                    oldDate: task.dueDate,
                    newDate: updates.dueDate
                });
                results.updates.push({ taskId: task.id, updates });
            }
        });

        return results;
    },

    calculateNextDueDate(task, fromDate = null) {
        if (!task.recurrenceType || task.recurrenceType === 'none') return null;
        if (!task.hasExplicitDate) return null;

        const baseDate = fromDate || task.dueDate || Utils.getTodayAsString();
        const config = task.recurrenceConfig || this._createRecurrenceConfig(task);

        switch (task.recurrenceType) {
            case 'daily': return this._getNextDailyDate(baseDate, config);
            case 'weekly': return this._getNextWeeklyDate(baseDate, config, task);
            case 'biweekly': return this._getNextBiweeklyDate(baseDate, config, task);
            case 'monthly': return this._getNextMonthlyDate(baseDate, config);
            default: return null;
        }
    },

    _getNextDailyDate(fromDate, config) {
        const today = Utils.getTodayAsString();
        let baseDate = fromDate < today ? today : fromDate;
        
        if (config.skipWeekends) {
            const todayDate = new Date(baseDate + 'T00:00:00');
            const dayOfWeek = todayDate.getDay();
            if (dayOfWeek === 0 || dayOfWeek === 6) {
                return this._getNextBusinessDay(baseDate, 0);
            }
            return baseDate;
        } else {
            return baseDate;
        }
    },

    _getNextWeeklyDate(fromDate, config, task) {
        const fromDay = new Date(fromDate + 'T00:00:00');
        const targetDayOfWeek = config.anchor.dayOfWeek;
        
        let nextDate = new Date(fromDay);
        const currentDayOfWeek = nextDate.getDay();
        let daysToAdd = (targetDayOfWeek - currentDayOfWeek + 7) % 7;
        
        if (daysToAdd === 0) daysToAdd = 7;
        
        nextDate.setDate(nextDate.getDate() + daysToAdd);

        if (config.skipWeekends) {
            while (nextDate.getDay() === 0 || nextDate.getDay() === 6) {
                nextDate.setDate(nextDate.getDate() + 1);
            }
        }

        return Utils.formatDateAsYYYYMMDD(nextDate);
    },

    _getNextBiweeklyDate(fromDate, config, task) {
        const anchorDateStr = config.anchor.anchorDate || fromDate;
        const anchorDate = new Date(anchorDateStr + 'T00:00:00');
        const fromDay = new Date(fromDate + 'T00:00:00');
        const targetDayOfWeek = config.anchor.dayOfWeek;
        
        const daysSinceAnchor = Math.floor((fromDay - anchorDate) / (1000 * 60 * 60 * 24));
        const biweeksPassed = Math.floor(daysSinceAnchor / 14);
        
        let nextDate = new Date(anchorDate);
        nextDate.setDate(nextDate.getDate() + ((biweeksPassed + 1) * 14));
        
        while (Utils.formatDateAsYYYYMMDD(nextDate) <= fromDate) {
            nextDate.setDate(nextDate.getDate() + 14);
        }
        
        const currentDayOfWeek = nextDate.getDay();
        if (currentDayOfWeek !== targetDayOfWeek) {
            let daysToAdd = (targetDayOfWeek - currentDayOfWeek + 7) % 7;
            if (daysToAdd < 0 || (daysToAdd === 0 && Utils.formatDateAsYYYYMMDD(nextDate) <= fromDate)) {
                nextDate.setDate(nextDate.getDate() + 14);
                daysToAdd = (targetDayOfWeek - nextDate.getDay() + 7) % 7;
            }
            nextDate.setDate(nextDate.getDate() + daysToAdd);
        }
        
        if (config.skipWeekends) {
            while (nextDate.getDay() === 0 || nextDate.getDay() === 6) {
                nextDate.setDate(nextDate.getDate() + 1);
            }
        }
        
        return Utils.formatDateAsYYYYMMDD(nextDate);
    },

    _getNextMonthlyDate(fromDate, config) {
        const fromDay = new Date(fromDate + 'T00:00:00');
        const targetDay = config.anchor.dayOfMonth;
        const behavior = config.anchor.behavior || this.MONTHLY_BEHAVIORS.FIXED;

        let currentMonthDate = new Date(fromDay.getFullYear(), fromDay.getMonth(), targetDay);
        let nextDate;
        
        if (Utils.formatDateAsYYYYMMDD(currentMonthDate) > fromDate) {
            nextDate = new Date(fromDay.getFullYear(), fromDay.getMonth(), 1);
        } else {
            nextDate = new Date(fromDay.getFullYear(), fromDay.getMonth() + 1, 1);
        }

        let monthsChecked = 0;
        const MAX_MONTHS_TO_CHECK = 13;

        while (monthsChecked < MAX_MONTHS_TO_CHECK) {
            const daysInNextMonth = new Date(nextDate.getFullYear(), nextDate.getMonth() + 1, 0).getDate();
            let actualDay;
            let skipThisMonth = false;

            switch (behavior) {
                case this.MONTHLY_BEHAVIORS.LAST_DAY:
                    actualDay = daysInNextMonth;
                    break;
                case this.MONTHLY_BEHAVIORS.NEAREST:
                    actualDay = Math.min(targetDay, daysInNextMonth);
                    break;
                case this.MONTHLY_BEHAVIORS.FIXED:
                    if (targetDay > daysInNextMonth) {
                        nextDate = new Date(nextDate.getFullYear(), nextDate.getMonth() + 2, 1);
                        monthsChecked++;
                        skipThisMonth = true;
                    } else {
                        actualDay = targetDay;
                    }
                    break;
                default:
                    actualDay = Math.min(targetDay, daysInNextMonth);
            }

            if (skipThisMonth) continue;

            nextDate.setDate(actualDay);

            const resultStr = Utils.formatDateAsYYYYMMDD(nextDate);
            if (resultStr <= fromDate) {
                nextDate = new Date(nextDate.getFullYear(), nextDate.getMonth() + 2, 1);
                monthsChecked++;
                continue;
            }

            if (config.skipWeekends) {
                const originalMonth = nextDate.getMonth();
                while (nextDate.getDay() === 0 || nextDate.getDay() === 6) {
                    nextDate.setDate(nextDate.getDate() + 1);
                    if (nextDate.getMonth() !== originalMonth) {
                        nextDate = new Date(nextDate.getFullYear(), originalMonth + 1, 0);
                        while (nextDate.getDay() === 0 || nextDate.getDay() === 6) {
                            nextDate.setDate(nextDate.getDate() - 1);
                        }
                        break;
                    }
                }
            }

            return Utils.formatDateAsYYYYMMDD(nextDate);
        }

        const fallbackDate = new Date(fromDay.getFullYear(), fromDay.getMonth() + 2, 1);
        return Utils.formatDateAsYYYYMMDD(fallbackDate);
    },

    performDailySystemMaintenance() {
        const today = Utils.getTodayAsString();
        const lastMaintenance = localStorage.getItem('lastRecurrenceMaintenance') || '';

        if (lastMaintenance === today) {
            console.log('✅ Manutenção já executada hoje, pulando...');
            return;
        }

        console.log('🔧 Iniciando manutenção de recorrência...');
        
        let statesUpdated = 0;
        let tasksReset = 0;

        TaskState.tasks.forEach(task => {
            if (task.recurrenceType === 'none' || !task.isCompleted) return;
            
            if (task.completionState === this.COMPLETION_STATES.COMPLETED_LOCKED &&
                task.lockUntilDate && today >= task.lockUntilDate) {
                task.completionState = this.COMPLETION_STATES.COMPLETED_UNLOCKED;
                task.lockUntilDate = null;
                statesUpdated++;
            }
        });

        TaskState.tasks.forEach(task => {
            if (task.recurrenceType === 'none' || !task.isCompleted) return;

            if (task.completionState === this.COMPLETION_STATES.COMPLETED_UNLOCKED) {
                const referenceDate = task.completedForDueDate || task.dueDate;
                if (referenceDate && today >= referenceDate) { 
                    task.completionState = this.COMPLETION_STATES.READY_FOR_CYCLE;
                    statesUpdated++;
                }
            }
        });

        TaskState.tasks.forEach(task => {
            if (task.recurrenceType === 'none' || !task.shouldAutoReset || task.completionState !== this.COMPLETION_STATES.READY_FOR_CYCLE) return;

            const uncompletionUpdates = this.markTaskAsIncomplete(task, today, false);
            Object.assign(task, uncompletionUpdates);
            TaskDataManager.updateTask(task.id, uncompletionUpdates, false);
            tasksReset++;
        });

        if (statesUpdated > 0 || tasksReset > 0) {
            StorageManager.save();
            EventBus.emit('render:required');
        }

        localStorage.setItem('lastRecurrenceMaintenance', today);
        this.clearStatusCache();
        this._logMaintenanceSummary();
    },

    _logMaintenanceSummary() {
        const recurringTasks = TaskState.tasks.filter(t => t.recurrenceType !== 'none');
        console.log(`📊 Resumo de Tarefas Recorrentes: Total ${recurringTasks.length}`);
    },

    getTaskVisualStatus(task) {
        const cacheKey = `${task.id}-${task.isCompleted}-${task.completionState}-${task.dueDate}-${task.lockUntilDate}`;
        
        if (this._statusCache.has(cacheKey)) {
            return this._statusCache.get(cacheKey);
        }
        
        let status;
        
        if (!task.isCompleted) {
            if (task.recurrenceType === 'none' || task.hasExplicitDate) {
                const overdue = Utils.isDateOverdue(task.dueDate);
                const dueToday = Utils.isDateDueToday(task.dueDate);
                status = {
                    status: 'incomplete',
                    overdue,
                    dueToday,
                    displayState: overdue ? 'overdue' : (dueToday ? 'due-today' : 'normal')
                };
            } else {
                const today = Utils.getTodayAsString();
                const dueToday = !task.lastCompletedDate || task.lastCompletedDate < today;
                status = {
                    status: 'incomplete',
                    overdue: false,
                    dueToday,
                    displayState: dueToday ? 'due-today' : 'normal'
                };
            }
        } else {
            const state = task.completionState || this.COMPLETION_STATES.COMPLETED_UNLOCKED;

            status = {
                status: 'completed',
                overdue: false,
                dueToday: false,
                displayState: 'completed',
                completionState: state,
                isLocked: state === this.COMPLETION_STATES.COMPLETED_LOCKED,
                isReadyForCycle: state === this.COMPLETION_STATES.READY_FOR_CYCLE,
                lockInfo: task.lockUntilDate ? {
                    lockedUntil: task.lockUntilDate,
                    daysRemaining: this._calculateDaysUntilDue(task.lockUntilDate, Utils.getTodayAsString())
                } : null
            };
        }
        
        this._statusCache.set(cacheKey, status);
        
        clearTimeout(this._cacheTimeout);
        this._cacheTimeout = setTimeout(() => {
            this._statusCache.clear();
        }, 500);
        
        return status;
    },

    updateTaskVisualDisplay(taskId) {
        const task = TaskState.tasks.find(t => t.id === taskId);
        if (!task) return;

        const visualStatus = this.getTaskVisualStatus(task);
        // Emissão de evento para desacoplar a manipulação direta do DOM da lógica de negócios.
        // O Renderer (quando modularizado) será responsável por escutar isso e atualizar as classes.
        EventBus.emit('task:visual-update-required', { taskId, visualStatus });
    },

    getTaskRecurrenceInfo(task) {
        if (!task.recurrenceType || task.recurrenceType === 'none') {
            return { hasRecurrence: false };
        }

        const config = task.recurrenceConfig || this._createRecurrenceConfig(task);
        const info = {
            hasRecurrence: true,
            type: task.recurrenceType,
            hasExplicitDate: task.hasExplicitDate,
            expectedNextDueDate: task.expectedNextDueDate
        };

        switch (task.recurrenceType) {
            case 'daily':
                info.description = config.skipWeekends ? 'Todo dia útil' : 'Todo dia';
                break;
            case 'weekly':
                const weekDays = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
                info.description = `Toda ${weekDays[config.anchor.dayOfWeek]}`;
                break;
            case 'biweekly':
                const biweekDays = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
                info.description = `A cada 2 semanas (${biweekDays[config.anchor.dayOfWeek]})`;
                break;
            case 'monthly':
                const day = config.anchor.dayOfMonth;
                const behavior = config.anchor.behavior;

                if (behavior === this.MONTHLY_BEHAVIORS.LAST_DAY) {
                    info.description = 'Todo último dia do mês';
                } else if (behavior === this.MONTHLY_BEHAVIORS.NEAREST) {
                    info.description = `Todo dia ${day} (ou mais próximo)`;
                } else {
                    info.description = `Todo dia ${day}`;
                }
                break;
        }

        if (task.isCompleted) {
            const visualStatus = this.getTaskVisualStatus(task);
            info.completionInfo = {
                state: visualStatus.completionState,
                isLocked: visualStatus.isLocked,
                lockUntil: visualStatus.lockInfo?.lockedUntil,
                isReadyForCycle: visualStatus.isReadyForCycle
            };
        }

        return info;
    },

    getTaskRecurrenceStatistics(task) {
        if (!task.completionHistory || task.completionHistory.length === 0) {
            return {
                totalCompletions: 0,
                anticipatedCompletions: 0,
                onTimeCompletions: 0,
                averageDaysEarly: 0
            };
        }

        const history = task.completionHistory;
        const anticipated = history.filter(h => h.wasAnticipated);
        const totalDaysEarly = anticipated.reduce((sum, h) => sum + h.daysEarly, 0);

        return {
            totalCompletions: history.length,
            anticipatedCompletions: anticipated.length,
            onTimeCompletions: history.length - anticipated.length,
            averageDaysEarly: anticipated.length > 0 ? (totalDaysEarly / anticipated.length).toFixed(1) : 0,
            lastCompletedCycle: history[history.length - 1]?.cycleNumber || 0
        };
    },

    clearStatusCache() {
        if (this._statusCache.size > 0) {
            this._statusCache.clear();
        }
        if (this._cacheTimeout) {
            clearTimeout(this._cacheTimeout);
            this._cacheTimeout = null;
        }
    },

    _calculateDaysUntilDue(dueDate, currentDate) {
        if (!dueDate) return 0;
        const due = new Date(dueDate + 'T00:00:00');
        const current = new Date(currentDate + 'T00:00:00');
        const diffTime = due - current;
        return Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    },

    _getNextBusinessDay(fromDate, daysToAdd) {
        let date = new Date(fromDate + 'T00:00:00');
        let businessDaysAdded = 0;

        while (businessDaysAdded < daysToAdd) {
            date.setDate(date.getDate() + 1);
            if (date.getDay() !== 0 && date.getDay() !== 6) {
                businessDaysAdded++;
            }
        }

        while (date.getDay() === 0 || date.getDay() === 6) {
            date.setDate(date.getDate() + 1);
        }

        return Utils.formatDateAsYYYYMMDD(date);
    },

    _isBusinessDay(date) {
        const dayOfWeek = date.getDay();
        return dayOfWeek !== 0 && dayOfWeek !== 6;
    }
};

window.RecurrenceManager = RecurrenceManager;