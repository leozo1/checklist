// js/core.js
// ===== SISTEMA DE EVENTOS =====
const EventBus = {
    events: {},
    initialized: false,
    
    init() {
        this.initialized = true;
        console.log('[EventBus] Inicializado');
    },
    
    on(event, callback) {
        if (!this.initialized) this.init();
        if (!this.events[event]) this.events[event] = [];
        this.events[event].push(callback);
        return () => this.off(event, callback);
    },
    
    off(event, callback) {
        if (this.events[event]) {
            this.events[event] = this.events[event].filter(cb => cb !== callback);
        }
    },
    
    emit(event, data) {
        if (!this.initialized) {
            console.warn(`[EventBus] Tentativa de emitir evento "${event}" antes da inicialização`);
            return;
        }
        if (this.events[event]) {
            this.events[event].forEach(callback => {
                try {
                    callback(data);
                } catch (error) {
                    console.error(`[EventBus] Erro no listener do evento "${event}":`, error);
                }
            });
        }
    },
    
    clearAll() {
        this.events = {};
    }
};

// ===== UTILITÁRIOS GERAIS (COMPLETO) =====
const Utils = {
    // --- Datas ---
    formatDateAsYYYYMMDD(date) {
        const y = date.getFullYear();
        const m = String(date.getMonth() + 1).padStart(2, '0');
        const d = String(date.getDate()).padStart(2, '0');
        return `${y}-${m}-${d}`;
    },

    getTodayAsString() {
        return this.formatDateAsYYYYMMDD(new Date());
    },

    addDaysToDate(baseDate, days) {
        const d = new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate());
        d.setDate(d.getDate() + days);
        return this.formatDateAsYYYYMMDD(d);
    },

    addDaysToDateString(dateString, days) {
        const date = new Date(dateString + 'T00:00:00');
        date.setDate(date.getDate() + days);
        return this.formatDateAsYYYYMMDD(date);
    },

    addBusinessDaysToDate(baseDate, days, skipWeekends = true) {
        let d = new Date(baseDate);
        d.setDate(d.getDate() + days);
        if (skipWeekends) {
            while (d.getDay() === 0 || d.getDay() === 6) {
                d.setDate(d.getDate() + 1);
            }
        }
        return this.formatDateAsYYYYMMDD(d);
    },

    isDateOverdue(dueDate) {
        if (!dueDate || !this.isValidDateString(dueDate)) return false;
        return dueDate < this.getTodayAsString();
    },

    isDateDueToday(dueDate) {
        if (!dueDate) return false;
        return dueDate === this.getTodayAsString();
    },

    isDateInPast(dateString) {
        if (!dateString || !this.isValidDateString(dateString)) return false;
        return dateString < this.getTodayAsString();
    },

    isDateInFuture(dateString) {
        if (!this.isValidDateString(dateString)) return false;
        return dateString > this.getTodayAsString();
    },

    calculateDaysBetween(dateString1, dateString2) {
        const date1 = new Date(dateString1 + 'T00:00:00');
        const date2 = new Date(dateString2 + 'T00:00:00');
        const diffTime = Math.abs(date2 - date1);
        return Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    },

    getDayNameFromDate(dateString, format = 'short') {
        const date = new Date(dateString + 'T00:00:00');
        const dayOfWeek = date.getDay();
        const names = {
            short: ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'],
            long: ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado']
        };
        return names[format] ? names[format][dayOfWeek] : names.short[dayOfWeek];
    },

    formatDueDateForDisplay(dateString) {
        if (!dateString || !this.isValidDateString(dateString)) return '';
        const date = new Date(dateString + 'T00:00:00');
        const today = this.getTodayAsString();
        const tomorrow = this.addDaysToDateString(today, 1);
        if (dateString === today) return 'Hoje';
        if (dateString === tomorrow) return 'Amanhã';
        const day = String(date.getDate()).padStart(2, '0');
        const month = String(date.getMonth() + 1).padStart(2, '0');
        const prefix = this.isDateOverdue(dateString) ? 'Venceu: ' : 'Vence: ';
        return prefix + day + '/' + month;
    },

    isValidDateString(dateString) {
        if (!dateString || typeof dateString !== 'string') return false;
        const regex = /^\d{4}-\d{2}-\d{2}$/;
        if (!regex.test(dateString)) return false;
        const [yearStr, monthStr, dayStr] = dateString.split('-');
        const year = parseInt(yearStr, 10);
        const month = parseInt(monthStr, 10);
        const day = parseInt(dayStr, 10);
        if (isNaN(year) || isNaN(month) || isNaN(day)) return false;
        if (year < 1900 || year > 2100) return false;
        if (month < 1 || month > 12) return false;
        if (day < 1 || day > 31) return false;
        const date = new Date(dateString + 'T00:00:00');
        if (isNaN(date.getTime())) return false;
        const reconstructed = this.formatDateAsYYYYMMDD(date);
        if (reconstructed !== dateString) return false;
        const daysInMonth = new Date(year, month, 0).getDate();
        if (day > daysInMonth) return false;
        return true;
    },

    isBusinessDay(dateString) {
        const date = new Date(dateString + 'T00:00:00');
        const dayOfWeek = date.getDay();
        return dayOfWeek !== 0 && dayOfWeek !== 6;
    },

    calculateNextBusinessDay(dateString) {
        let date = new Date(dateString + 'T00:00:00');
        do {
            date.setDate(date.getDate() + 1);
        } while (date.getDay() === 0 || date.getDay() === 6);
        return this.formatDateAsYYYYMMDD(date);
    },

    // --- Conversão de texto ---
    convertLineBreaksToHTML(text) {
        if (!text) return '';
        return text.replace(/\n/g, '<br>');
    },

    convertHTMLToLineBreaks(text) {
        if (!text) return '';
        return text.replace(/<br\s*\/?>/gi, '\n');
    },

    sanitizeHtmlForDisplay(text) {
        const div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML;
    },

    escapeTextForSingleQuote(text) {
        return String(text).replace(/'/g, "\\'");
    },

    escapeAttribute(text) {
        return String(text ?? '')
            .replace(/&/g, '&amp;')
            .replace(/"/g, '&quot;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;');
    },

    truncateTextWithEllipsis(text, maxLen) {
        return text && text.length > maxLen ? text.substring(0, maxLen) + '…' : text;
    },

    sanitizeUserInput(text, maxLength = 500) {
        if (!text) return '';
        let sanitized = String(text)
            .replace(/[<>]/g, '')
            .trim();
        if (sanitized.length > maxLength) {
            sanitized = sanitized.substring(0, maxLength);
        }
        return sanitized;
    },

    // --- Validação de estrutura ---
    validateTaskStructure(task) {
        const errors = [];
        if (!task) {
            errors.push('Tarefa não pode ser nula');
            return { valid: false, errors };
        }
        if (!task.title || typeof task.title !== 'string' || !task.title.trim()) {
            errors.push('Título é obrigatório e deve ser uma string não vazia');
        }
        if (!task.columnType || typeof task.columnType !== 'string' || !task.columnType.trim()) {
            errors.push('Tipo da coluna é obrigatório e deve ser uma string não vazia');
        }
        if (task.dueDate && !this.isValidDateString(task.dueDate)) {
            errors.push('Data de vencimento inválida (formato: YYYY-MM-DD)');
        }
        if (task.recurrenceType && !['none', 'daily', 'weekly', 'biweekly', 'monthly'].includes(task.recurrenceType)) {
            errors.push('Tipo de recorrência inválido');
        }
        if (task.subtasks && !Array.isArray(task.subtasks)) {
            errors.push('Subtasks deve ser um array');
        }
        if (task.tags && !Array.isArray(task.tags)) {
            errors.push('Tags deve ser um array');
        }
        if (typeof task.isCompleted !== 'boolean') {
            errors.push('isCompleted deve ser um booleano');
        }
        return { valid: errors.length === 0, errors };
    },

    isValidHexColor(color) {
        return /^#[0-9A-Fa-f]{6}$/.test(color);
    },

    validateSystemDataIntegrity() {
        const issues = [];
        TaskState.tasks.forEach(task => {
            if (!task.id) issues.push(`Tarefa sem ID: ${task.title}`);
            if (!task.title) issues.push(`Tarefa sem título: ID ${task.id}`);
            if (!task.columnType) issues.push(`Tarefa sem tipo da coluna: ${task.title}`);
            if (task.recurrenceType && task.recurrenceType !== 'none') {
                if (task.hasExplicitDate && !task.dueDate) {
                    issues.push(`Tarefa recorrente sem data: ${task.title}`);
                }
                if (!task.completionState) {
                    issues.push(`Tarefa recorrente sem estado de completude: ${task.title}`);
                }
            }
            if (task.subtasks) {
                task.subtasks.forEach((sub, index) => {
                    if (!sub.id) issues.push(`Subtarefa sem ID: ${task.title} > ${sub.text}`);
                    if (!sub.text) issues.push(`Subtarefa sem texto: ${task.title} > índice ${index}`);
                });
            }
        });
        if (issues.length === 0) {
            console.log('✅ Validação de integridade: Nenhum problema encontrado');
        } else {
            console.warn('⚠️ Problemas de integridade encontrados:');
            issues.forEach(issue => console.warn('  -', issue));
        }
        return { isValid: issues.length === 0, issues };
    },

    // --- Utilitários de array ---
    reorderArrayItem(array, fromIndex, toIndex) {
        const newArray = [...array];
        const [movedItem] = newArray.splice(fromIndex, 1);
        newArray.splice(toIndex, 0, movedItem);
        return newArray;
    },

    getUniqueArrayItems(array) {
        return [...new Set(array)];
    },

    groupArrayByProperty(array, key) {
        return array.reduce((groups, item) => {
            const groupKey = typeof key === 'function' ? key(item) : item[key];
            if (!groups[groupKey]) groups[groupKey] = [];
            groups[groupKey].push(item);
            return groups;
        }, {});
    },

    areArraysEqual(arr1, arr2) {
        if (arr1.length !== arr2.length) return false;
        return arr1.every((item, index) => item === arr2[index]);
    },

    // --- Tags ---
    createNewTag(tagName) {
        if (!tagName || !tagName.trim()) return false;
        const trimmedTag = tagName.trim();
        if (AppSettings.availableTags.includes(trimmedTag)) return false;
        AppSettings.availableTags.push(trimmedTag);
        StorageManager.save();
        EventBus.emit('tag:added', trimmedTag);
        return true;
    },

    deleteTagFromSystem(tagName) {
        const index = AppSettings.availableTags.indexOf(tagName);
        if (index === -1) return false;
        AppSettings.availableTags.splice(index, 1);
        TaskState.tasks.forEach(task => {
            if (task.tags && task.tags.includes(tagName)) {
                task.tags = task.tags.filter(tag => tag !== tagName);
            }
        });
        StorageManager.save();
        EventBus.emit('tag:removed', tagName);
        return true;
    },

    areAnyTagsInUse() {
        return TaskState.tasks.some(task => task.tags && task.tags.length > 0) ||
               AppSettings.availableTags.length > 0;
    },

    getAllTagsCurrentlyInUse() {
        const tagsInUse = new Set();
        TaskState.tasks.forEach(task => {
            if (task.tags) {
                task.tags.forEach(tag => tagsInUse.add(tag));
            }
        });
        return Array.from(tagsInUse);
    },

    toggleTagFilter(tag) {
        if (!tag || typeof tag !== 'string' || !tag.trim()) {
            console.error('[Utils] Tag inválida fornecida para filtro:', tag);
            return;
        }
        tag = tag.trim();
        console.log('[Utils] Alternando filtro da tag:', tag);
        if (!Array.isArray(FilterState.activeTagFilters)) {
            FilterState.activeTagFilters = [];
        }
        const index = FilterState.activeTagFilters.indexOf(tag);
        if (index === -1) {
            FilterState.activeTagFilters.push(tag);
        } else {
            FilterState.activeTagFilters.splice(index, 1);
        }
        console.log('[Utils] Filtros ativos após alteração:', FilterState.activeTagFilters);
        DebounceManager.execute('tag-filter', () => {
            EventBus.emit('tag:filter-changed', FilterState.activeTagFilters);
            EventBus.emit('render:required');
        }, 100);
    },

    clearAllActiveTagFilters() {
        console.log('[Utils] Limpando todos os filtros de tag');
        FilterState.activeTagFilters = [];
        EventBus.emit('tag:filter-changed', FilterState.activeTagFilters);
        EventBus.emit('render:required');
    },

    // --- Estado do sistema ---
    getTasksRequiringAttention() {
        const results = { overdue: [], dueToday: [], completedLocked: [], readyForCycle: [] };
        TaskState.tasks.forEach(task => {
            const visualStatus = RecurrenceManager.getTaskVisualStatus(task);
            if (!task.isCompleted) {
                if (visualStatus.overdue) results.overdue.push(task);
                else if (visualStatus.dueToday) results.dueToday.push(task);
            } else {
                if (visualStatus.isLocked) results.completedLocked.push(task);
                if (visualStatus.isReadyForCycle) results.readyForCycle.push(task);
            }
        });
        return results;
    },

    getRecurrenceSystemSummary() {
        const summary = { daily: 0, weekly: 0, biweekly: 0, monthly: 0, total: 0, withAutoReset: 0, completedLocked: 0 };
        TaskState.tasks.forEach(task => {
            if (task.recurrenceType === 'none') return;
            summary.total++;
            summary[task.recurrenceType]++;
            if (task.shouldAutoReset) summary.withAutoReset++;
            if (task.completionState === RecurrenceManager.COMPLETION_STATES.COMPLETED_LOCKED) {
                summary.completedLocked++;
            }
        });
        return summary;
    },

    getCompleteSystemStatus() {
        const lastMaintenance = localStorage.getItem('lastRecurrenceMaintenance') || 'Nunca';
        const attention = this.getTasksRequiringAttention();
        const summary = this.getRecurrenceSystemSummary();
        return {
            lastMaintenance,
            tasksNeedingAttention: {
                overdue: attention.overdue.length,
                dueToday: attention.dueToday.length,
                completedLocked: attention.completedLocked.length,
                readyForCycle: attention.readyForCycle.length
            },
            recurrenceSummary: summary,
            totalTasks: TaskState.tasks.length,
            currentProfile: TaskState.currentProfile,
            totalProfiles: Object.keys(TaskState.profiles).length
        };
    },

    getGeneralStatistics() {
        const tasks = TaskState.tasks;
        const completed = tasks.filter(t => t.isCompleted).length;
        const overdue = tasks.filter(t => !t.isCompleted && this.isDateOverdue(t.dueDate)).length;
        const dueToday = tasks.filter(t => !t.isCompleted && this.isDateDueToday(t.dueDate)).length;
        const recurring = tasks.filter(t => t.recurrenceType !== 'none').length;
        const withTags = tasks.filter(t => t.tags && t.tags.length > 0).length;
        const withSubtasks = tasks.filter(t => t.subtasks && t.subtasks.length > 0).length;
        const types = new Set(tasks.map(t => t.columnType));
        return {
            total: tasks.length,
            completed,
            incomplete: tasks.length - completed,
            overdue,
            dueToday,
            recurring,
            withTags,
            withSubtasks,
            types: types.size,
            completionRate: tasks.length > 0 ? Math.round((completed / tasks.length) * 100) : 0
        };
    },

    performDataCleanup() {
        let cleaned = 0;
        TaskState.tasks.forEach(task => {
            if (task.completionHistory && task.completionHistory.length > 50) {
                task.completionHistory = task.completionHistory.slice(-50);
                cleaned++;
            }
        });
        if (cleaned > 0) {
            StorageManager.save();
            console.log(`🧹 Limpeza concluída: ${cleaned} tarefa(s) otimizada(s)`);
        } else {
            console.log('✨ Nenhuma limpeza necessária');
        }
        return cleaned;
    },

    displayMaintenanceIndicator() {
        const existing = document.getElementById('maintenance-indicator');
        if (existing) return;
        const indicator = document.createElement('div');
        indicator.id = 'maintenance-indicator';
        indicator.className = 'maintenance-indicator';
        indicator.innerHTML = `
            <div class="maintenance-indicator-spinner"></div>
            <span>Executando manutenção...</span>
        `;
        document.body.appendChild(indicator);
        setTimeout(() => indicator.remove(), 2000);
    },

    forceCompleteRerender() {
        Renderer.renderCompleteInterface();
    },

    executeWithPreservedUIState(callback) {
        const scrollY = window.scrollY;
        const scrollX = document.querySelector('.columns-viewport')?.scrollLeft || 0;
        const openTaskMenu = UIState.openMenuInstances.taskMenu.id;
        const openSubtaskMenu = { ...UIState.openMenuInstances.subtaskMenu };
        const openColumnMenu = { ...UIState.openMenuInstances.columnMenu };
        callback();
        requestAnimationFrame(() => {
            window.scrollTo(0, scrollY);
            const viewport = document.querySelector('.columns-viewport');
            if (viewport) viewport.scrollLeft = scrollX;
            if (openTaskMenu && TaskState.tasks.find(t => t.id === openTaskMenu)) {
                UIState.openMenuInstances.taskMenu.id = openTaskMenu;
            }
            if (openSubtaskMenu.taskId && TaskState.tasks.find(t => t.id === openSubtaskMenu.taskId)) {
                UIState.openMenuInstances.subtaskMenu = openSubtaskMenu;
            }
            if (openColumnMenu.columnType && TaskState.columnTypeOrder.includes(openColumnMenu.columnType)) {
                UIState.openMenuInstances.columnMenu = openColumnMenu;
            }
            MenuSystem.renderAllMenus();
        });
    },

    generateRecurrenceTooltip(task) {
        if (!task.recurrenceType || task.recurrenceType === 'none') return '';
        const info = RecurrenceManager.getTaskRecurrenceInfo(task);
        let tooltip = `Recorrente: ${info.description}`;
        if (task.isCompleted) {
            const visualStatus = RecurrenceManager.getTaskVisualStatus(task);
            if (visualStatus.isLocked) {
                tooltip += `\nTravada até: ${task.lockUntilDate}`;
            } else if (visualStatus.isReadyForCycle) {
                tooltip += `\nPronta para próximo ciclo`;
            }
        }
        return tooltip;
    },

    getAllColumnTypesAcrossProfiles() {
        const allTypes = new Set();
        for (const profile in TaskState.profiles) {
            (TaskState.profiles[profile] || []).forEach(task => {
                if (task.columnType) allTypes.add(task.columnType);
            });
        }
        return Array.from(allTypes);
    },

    hasActiveModalInput() {
        return UIState.hasActiveModalInput;
    },

    doesCurrentModalHaveInputs() {
        const modal = document.querySelector('.modal-dialog');
        if (!modal) return false;
        return modal.querySelector('input, textarea, select') !== null;
    },

    animateMenuBorderFlash(element) {
        if (!element) return;
        element.style.boxShadow = '0 0 0 2px #ef4444';
        setTimeout(() => { element.style.boxShadow = ''; }, 500);
    },

    preventOverlayOpenIfExists(callback) {
        if (document.querySelector('.modal-overlay') || UIState.isShowingShortcutsHelp) return;
        callback();
    },

    // --- Depuração ---
    logDetailedRecurrenceStatus(taskId) {
        const task = TaskState.tasks.find(t => t.id === taskId);
        if (!task) { console.log('❌ Tarefa não encontrada'); return; }
        console.group(`🔍 DEBUG: ${task.title}`);
        console.log('📋 Informações Básicas:');
        console.log('  - Recorrência:', task.recurrenceType);
        console.log('  - Completa:', task.isCompleted);
        console.log('  - Data vencimento:', task.dueDate);
        console.log('  - Tem data explícita:', task.hasExplicitDate);
        console.log('\n🔄 Estado de Completude:');
        console.log('  - Estado atual:', task.completionState);
        console.log('  - Travada até:', task.lockUntilDate || 'N/A');
        console.log('  - Completada para data:', task.completedForDueDate || 'N/A');
        console.log('  - Última completude:', task.lastCompletedDate || 'N/A');
        console.log('  - Auto-reset:', task.shouldAutoReset ? 'Ativado' : 'Desativado');
        if (task.recurrenceType !== 'none') {
            const recInfo = RecurrenceManager.getTaskRecurrenceInfo(task);
            console.log('\n📅 Informações de Recorrência:');
            console.log('  - Descrição:', recInfo.description);
            console.log('  - Próxima data esperada:', task.expectedNextDueDate || 'N/A');
            if (task.recurrenceConfig) console.log('  - Configuração:', task.recurrenceConfig);
            const stats = RecurrenceManager.getTaskRecurrenceStatistics(task);
            console.log('\n📊 Estatísticas:');
            console.log('  - Total completudes:', stats.totalCompletions);
            console.log('  - Antecipadas:', stats.anticipatedCompletions);
            console.log('  - No prazo:', stats.onTimeCompletions);
            if (stats.averageDaysEarly > 0) console.log('  - Média antecipação:', stats.averageDaysEarly, 'dias');
        }
        const visualStatus = RecurrenceManager.getTaskVisualStatus(task);
        console.log('\n👁️ Status Visual:');
        console.log('  - Status:', visualStatus.status);
        console.log('  - Display:', visualStatus.displayState);
        console.log('  - Vencida:', visualStatus.overdue);
        console.log('  - Vence hoje:', visualStatus.dueToday);
        if (visualStatus.isLocked) {
            console.log('  - Travada: Sim');
            console.log('  - Dias restantes:', visualStatus.lockInfo?.daysRemaining);
        }
        if (task.completionHistory && task.completionHistory.length > 0) {
            console.log('\n📜 Histórico (últimas 5):');
            task.completionHistory.slice(-5).forEach((entry, index) => {
                console.log(`  ${index + 1}. Ciclo ${entry.cycleNumber}: ${entry.completedAt}`,
                    entry.wasAnticipated ? `(${entry.daysEarly} dias antes)` : '(no prazo)');
            });
        }
        console.groupEnd();
    },

    exportRecurrenceDataForAnalysis() {
        const data = TaskState.tasks
            .filter(t => t.recurrenceType !== 'none')
            .map(task => {
                const recInfo = RecurrenceManager.getTaskRecurrenceInfo(task);
                const stats = RecurrenceManager.getTaskRecurrenceStatistics(task);
                const visualStatus = RecurrenceManager.getTaskVisualStatus(task);
                return {
                    id: task.id,
                    titulo: task.title,
                    tipo: task.columnType,
                    recorrencia: recInfo.description,
                    completa: task.isCompleted,
                    estado: task.completionState,
                    data_vencimento: task.dueDate,
                    proxima_data: task.expectedNextDueDate,
                    auto_reset: task.shouldAutoReset,
                    total_completudes: stats.totalCompletions,
                    completudes_antecipadas: stats.anticipatedCompletions,
                    media_antecipacao: stats.averageDaysEarly,
                    status_visual: visualStatus.displayState
                };
            });
        console.log('📊 Dados de Recorrência:', data);
        console.log('💾 Para exportar como JSON, copie o array acima');
        return data;
    }
};

// Exportar para o escopo global
window.EventBus = EventBus;
window.Utils = Utils;