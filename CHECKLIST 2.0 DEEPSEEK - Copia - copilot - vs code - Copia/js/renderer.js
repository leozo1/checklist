// js/renderer.js
// ===== NOTIFICATION SYSTEM =====
const NotificationSystem = {
    show(message, duration = 3000, action = null) {
        const toast = document.createElement('div');
        toast.className = 'toast-notification';
        toast.innerHTML = `
            <span>${message}</span>
            ${action ? `<button onclick="${action.onclick}">${action.label}</button>` : ''}
        `;
        document.body.appendChild(toast);
        setTimeout(() => {
            toast.classList.add('fade-out');
            setTimeout(() => toast.remove(), 300);
        }, duration);
    }
};

// ===== MODAL MANAGER (básico para prompts/confirms) =====
const ModalManager = {
    currentModal: null,

    async createModal(title, content, buttons = []) {
        return new Promise((resolve) => {
            const overlay = document.createElement('div');
            overlay.className = 'modal-overlay';

            const dialog = document.createElement('div');
            dialog.className = 'modal-dialog';

            const header = document.createElement('div');
            header.className = 'flex justify-between items-center mb-4';
            header.innerHTML = `<h2 class="text-xl font-bold">${title}</h2><button class="text-slate-400 hover:text-white text-2xl modal-close">&times;</button>`;

            const body = document.createElement('div');
            body.className = 'mb-4';
            body.innerHTML = content;

            const footer = document.createElement('div');
            footer.className = 'flex gap-2 justify-end';

            buttons.forEach(button => {
                const btn = document.createElement('button');
                btn.className = button.primary ? 'cosmic-btn' : 'cosmic-btn-secondary';
                btn.textContent = button.text;
                btn.onclick = async () => {
                    try {
                        const result = button.action ? await button.action() : true;
                        if (result === false) return;
                        this.closeModal();
                        resolve(result);
                    } catch (error) {
                        console.error('[ModalManager] Erro na ação do botão:', error);
                        this.closeModal();
                        resolve(null);
                    }
                };
                footer.appendChild(btn);
            });

            if (buttons.length === 0) {
                const closeBtn = document.createElement('button');
                closeBtn.className = 'cosmic-btn-secondary';
                closeBtn.textContent = 'Fechar';
                closeBtn.onclick = () => { this.closeModal(); resolve(null); };
                footer.appendChild(closeBtn);
            }

            dialog.appendChild(header);
            dialog.appendChild(body);
            dialog.appendChild(footer);
            overlay.appendChild(dialog);

            const closeModal = () => { this.closeModal(); resolve(null); };
            overlay.onclick = (e) => {
                if (e.target === overlay) {
                    if (Utils.hasActiveModalInput() && Utils.doesCurrentModalHaveInputs()) {
                        Utils.animateMenuBorderFlash(dialog);
                    } else if (Utils.doesCurrentModalHaveInputs() && !Utils.hasActiveModalInput()) {
                        Utils.animateMenuBorderFlash(dialog);
                    } else {
                        closeModal();
                    }
                }
            };

            header.querySelector('.modal-close').onclick = closeModal;
            document.getElementById('modal-container').innerHTML = '';
            document.getElementById('modal-container').appendChild(overlay);
            this.currentModal = overlay;

            const firstInput = dialog.querySelector('input');
            if (firstInput) firstInput.focus();

            const handleKeyDown = (e) => {
                if (e.key === 'Escape') closeModal();
            };
            document.addEventListener('keydown', handleKeyDown);
            this.currentModal._handleKeyDown = handleKeyDown;
        });
    },

    closeModal() {
        const wasCalendarModal = this.currentModal && this.currentModal.classList.contains('calendar-modal-overlay');
        if (this.currentModal && this.currentModal._handleKeyDown) {
            document.removeEventListener('keydown', this.currentModal._handleKeyDown);
        }
        document.getElementById('modal-container').innerHTML = '';
        this.currentModal = null;
        UIState.hasActiveModalInput = false;
        if (wasCalendarModal) UIState.showCalendar = false;
    },

    async confirm(title, message) {
        return await this.createModal(title, `<div class="text-slate-300">${message}</div>`, [
            { text: 'Cancelar', action: () => null },
            { text: 'Confirmar', primary: true, action: () => true }
        ]);
    },

    async prompt(title, placeholder = '', defaultValue = '') {
        return await this.createModal(title, `<input type="text" class="w-full bg-slate-700 text-white px-3 py-2 rounded-lg border border-slate-600" value="${defaultValue}" placeholder="${placeholder}" id="modal-prompt-input">`, [
            { text: 'Cancelar', primary: false, action: () => null },
            { text: 'OK', primary: true, action: () => {
                const input = document.getElementById('modal-prompt-input');
                return input ? input.value : null;
            } }
        ]);
    },

    async alert(title, message) {
        return await this.createModal(title, `<div class="text-slate-300">${message}</div>`, [
            { text: 'OK', primary: true, action: () => true }
        ]);
    }
};

// ===== RENDERER PRINCIPAL (completo) =====
const ColumnResizeSystem = {
    MIN_WIDTH: 220,
    MAX_WIDTH: 900,
    DEFAULT_WIDTH: 350,
    isResizing: false,
    _active: null,
    _onMove: null,
    _onUp: null,

    getWidth(columnType) {
        const saved = UIState.columnWidths && UIState.columnWidths[columnType];
        const n = parseInt(saved, 10);
        return Number.isFinite(n) ? n : this.DEFAULT_WIDTH;
    },

    findColumn(columnType) {
        return Array.from(document.querySelectorAll('.column')).find(col => col.dataset.columnType === columnType) || null;
    },

    applyWidth(columnType, widthPx, persist = false) {
        const clamped = Math.min(this.MAX_WIDTH, Math.max(this.MIN_WIDTH, Math.round(widthPx)));
        if (!UIState.columnWidths) UIState.columnWidths = {};
        UIState.columnWidths[columnType] = clamped;
        const col = this.findColumn(columnType);
        if (col) col.style.width = clamped + 'px';
        if (persist) StorageManager.save();
        return clamped;
    },

    resetWidth(columnType) {
        if (UIState.columnWidths) delete UIState.columnWidths[columnType];
        const col = this.findColumn(columnType);
        if (col) col.style.width = '';
        StorageManager.save();
    },

    start(event, columnType) {
        event.preventDefault();
        event.stopPropagation();
        if (event.button !== 0) return;

        const col = event.currentTarget.closest('.column');
        if (!col) return;

        this.isResizing = true;
        col.draggable = false;
        col.classList.add('resizing');
        this._active = {
            columnType,
            startX: event.clientX,
            startWidth: col.getBoundingClientRect().width,
            column: col
        };
        document.body.classList.add('col-resizing');
        this._onMove = this._handleMove.bind(this);
        this._onUp = this._handleUp.bind(this);
        document.addEventListener('mousemove', this._onMove);
        document.addEventListener('mouseup', this._onUp);
    },

    _handleMove(event) {
        if (!this._active) return;
        const delta = event.clientX - this._active.startX;
        this.applyWidth(this._active.columnType, this._active.startWidth + delta, false);
    },

    _handleUp() {
        if (!this._active) return;
        const { column } = this._active;
        column.draggable = true;
        column.classList.remove('resizing');
        document.body.classList.remove('col-resizing');
        document.removeEventListener('mousemove', this._onMove);
        document.removeEventListener('mouseup', this._onUp);
        this.isResizing = false;
        this._active = null;
        StorageManager.save();
    }
};

const Renderer = {
    _domCache: {},

    _getElement(id) {
        if (!this._domCache[id]) {
            this._domCache[id] = document.getElementById(id);
        }
        return this._domCache[id];
    },

    _clearCache() {
        this._domCache = {};
    },

    renderCompleteInterface() {
        console.log('[Renderer] Renderização completa iniciada');
        const startTime = performance.now();
        const app = this._getElement('app');
        if (!app) return;

        const previousScrollY = window.scrollY;
        const viewport = document.querySelector('.columns-viewport');
        const previousViewportScrollY = viewport ? viewport.scrollTop : 0;
        const previousViewportScrollX = viewport ? viewport.scrollLeft : 0;

        const html = this._buildCompleteHTML();
        app.innerHTML = html;
        this._clearCache();

        this._domCache.topSection = document.querySelector('.top-section');
        this._domCache.columnsViewport = document.querySelector('.columns-viewport');
        this._domCache.columnsWrapper = document.getElementById('columns-wrapper');

        requestAnimationFrame(() => {
            if (previousScrollY > 0) window.scrollTo({ top: previousScrollY, left: 0, behavior: 'instant' });
            const newViewport = document.querySelector('.columns-viewport');
            if (newViewport) {
                if (previousViewportScrollX > 0) newViewport.scrollLeft = previousViewportScrollX;
                if (previousViewportScrollY > 0) newViewport.scrollTop = previousViewportScrollY;
            }
        });

        this._attachEventListeners();
        MenuSystem.renderAllMenus();

        const endTime = performance.now();
        console.log(`[Renderer] Renderização completa: ${(endTime - startTime).toFixed(2)}ms`);
    },

    _buildCompleteHTML() {
        const stats = TaskBusinessLogic.getGeneralStatistics();
        const activeTypes = new Set(TaskState.tasks.map(task => task.columnType));
        const ordered = [...TaskState.columnTypeOrder];
        activeTypes.forEach(type => { if (!ordered.includes(type)) ordered.push(type); });
        TaskState.columnTypeOrder.forEach(type => { if (!ordered.includes(type)) ordered.push(type); });

        const overdueAll = TaskBusinessLogic.getOverdueTasksAcrossProfiles();
        const dueTodayAll = TaskBusinessLogic.getDueTodayTasksAcrossProfiles();
        const tagsInUse = Utils.getAllTagsCurrentlyInUse();

        let html = this._buildTopSectionHTML(stats, overdueAll, dueTodayAll, tagsInUse);
        html += '<div style="height: 50px;"></div>';
        html += '<div class="columns-viewport"><div class="columns-wrapper" id="columns-wrapper">';
        ordered.forEach(columnType => {
            html += this._buildColumnHTML(columnType);
        });
        html += '</div></div>';
        return '<div class="app-content">' + html + '</div>' + ShortcutSystem.renderShortcutsHelpOverlay();
    },

    _buildTopSectionHTML(stats, overdueAll, dueTodayAll, tagsInUse) {
        const shouldShowAlerts = AppSettings.shouldShowAlerts;
        const shouldShowTagManager = AppSettings.shouldShowTagManager && Utils.areAnyTagsInUse();
        const shouldShowTagFilters = AppSettings.shouldShowTagFilters;

        let html = '<div class="top-section"><div class="top-content">';
        html += '<div class="top-controls">';
        html += '<div class="top-left">';
        html += `<h1 id="page-title" class="text-2xl font-bold text-white flex items-center gap-2 cursor-pointer page-title-btn"><span class="text-3xl flex-shrink-0">✓</span> <span class="truncated-text" title="${Utils.sanitizeHtmlForDisplay(FilterState.pageTitle)}">${Utils.sanitizeHtmlForDisplay(FilterState.pageTitle)}</span></h1>`;
        html += `<button onclick="ProfileManager.showMenu()" class="cosmic-btn-secondary" title="${Utils.sanitizeHtmlForDisplay(TaskState.currentProfile)}">📁 ${Utils.sanitizeHtmlForDisplay(Utils.truncateTextWithEllipsis(TaskState.currentProfile, 12))}</button>`;
        html += '</div>';

        if (FilterState.activeTagFilters.length > 0) {
            html += `<div class="tag-filter-indicator"><span class="filter-text">🔍 Filtros: <strong>${FilterState.activeTagFilters.map(tag => Utils.sanitizeHtmlForDisplay(tag)).join(', ')}</strong></span><button onclick="Utils.clearAllActiveTagFilters()" class="filter-clear-btn" title="Limpar filtros">✕</button></div>`;
        }

        if (FilterState.dateFilter) {
            const selectedDate = new Date(FilterState.dateFilter + 'T00:00:00');
            const dateLabel = selectedDate.toLocaleDateString('pt-BR');
            html += `<div class="date-filter-indicator"><span class="filter-text">📅 Data: <strong>${dateLabel}</strong></span><button onclick="CalendarSystem.selectDay('${FilterState.dateFilter}')" class="filter-clear-btn" title="Limpar filtro de data">✕</button></div>`;
        }

        html += '<div class="top-right">';
        const searchValue = String(FilterState.searchQuery || '')
            .replace(/&/g, '&amp;')
            .replace(/"/g, '&quot;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;');
        html += `<div class="global-search-wrap"><input id="global-search-input" class="global-search-input" type="search" value="${searchValue}" placeholder="Buscar tarefas..." oninput="SearchSystem.onInput(this.value)" aria-label="Buscar tarefas" /></div>`;
        html += '<button onclick="Renderer.displaySettingsModal()" class="cosmic-btn-secondary">⚙️</button>';

        if (shouldShowAlerts) {
            const hasAlerts = overdueAll.length > 0 || dueTodayAll.length > 0;
            const alertCount = overdueAll.length + dueTodayAll.length;
            const alertClass = hasAlerts ? 'border-2 border-yellow-500 attention-badge' : '';
            html += `<button onclick="AlertSystem.show()" class="cosmic-btn-secondary ${alertClass}">⚠️ ${hasAlerts ? alertCount + ' Alertas' : 'Alertas'}</button>`;
        }

        if (shouldShowTagManager && shouldShowTagFilters && tagsInUse.length > 0) {
            tagsInUse.forEach(tag => {
                const isActive = FilterState.activeTagFilters.includes(tag);
                html += `<button onclick="Utils.toggleTagFilter('${Utils.escapeTextForSingleQuote(tag)}')" class="tag ${isActive ? 'tag-filter-active' : ''}">${Utils.sanitizeHtmlForDisplay(tag)}</button>`;
            });
        }

        html += `<button onclick="CalendarSystem.toggle()" class="cosmic-btn-secondary ${FilterState.dateFilter ? 'calendar-filter-active' : ''}" title="Calendário">📅</button>`;
        html += '<button onclick="ModalSystem.displayTaskModal()" class="cosmic-btn">+ Nova Tarefa</button>';
        html += '</div></div>';

        html += '<div class="grid grid-cols-3 gap-3 mb-3">';
        html += `<div class="bg-slate-700/50 rounded-lg p-3"><div class="text-slate-400 text-xs">Total</div><div class="text-2xl font-bold text-white">${stats.total}</div></div>`;
        html += `<div class="bg-slate-700/50 rounded-lg p-3"><div class="text-slate-400 text-xs">Concluídas</div><div class="text-2xl font-bold text-green-400">${stats.completed}</div></div>`;
        html += `<div class="bg-slate-700/50 rounded-lg p-3"><div class="text-slate-400 text-xs">Progresso</div><div class="text-2xl font-bold text-blue-400">${stats.percentage}%</div></div>`;
        html += '</div>';

        html += `<div class="bg-slate-700 rounded-full h-2 overflow-hidden"><div class="bg-gradient-to-r from-blue-500 to-green-500 h-full transition-all duration-500 rounded-full" style="width:${stats.percentage}%"></div></div>`;
        html += '</div></div>';
        return html;
    },

    _buildColumnHTML(columnType) {
        const isCollapsed = UIState.collapsedColumnsByType[columnType] === true;
        const globalMinimized = UIState.isCompactViewByColumn[columnType] === true;
        const columnTasks = TaskViewManager.getSortedTasksForColumn(columnType, FilterState.activeTagFilters);
        const escapedType = Utils.escapeTextForSingleQuote(columnType);
        const savedWidth = UIState.columnWidths && UIState.columnWidths[columnType];
        const parsedWidth = parseInt(savedWidth, 10);
        const widthStyle = Number.isFinite(parsedWidth) ? ` style="width:${parsedWidth}px"` : '';

        let html = `<div class="column ${isCollapsed ? 'minimized' : ''}" data-column-type="${Utils.sanitizeHtmlForDisplay(columnType)}"${widthStyle} draggable="true" ondragstart="DragDropSystem.handleColumnDragStart(event,'${escapedType}')" ondragend="DragDropSystem.handleColumnDragEnd(event)" ondragover="DragDropSystem.handleColumnDragOver(event,'${escapedType}')" ondrop="DragDropSystem.handleColumnDrop(event,'${escapedType}')">`;
        html += `<div class="column-resize-handle" title="Arraste para ajustar a largura" draggable="false" onmousedown="ColumnResizeSystem.start(event,'${escapedType}')" ondragstart="event.preventDefault(); event.stopPropagation();"></div>`;

        html += '<div class="bg-slate-800/50 backdrop-blur-lg rounded-lg p-3 mb-3 shadow-xl border border-slate-700">';
        html += '<div class="flex items-center justify-between">';
        html += `<h2 class="text-white text-base font-bold flex items-center gap-2 cursor-pointer flex-1" onclick="Renderer.toggleColumnCollapsedState('${Utils.escapeTextForSingleQuote(columnType)}')">`;
        html += '<span class="type-header" style="flex:1; min-width:0;">';
        html += `<span class="type-name" title="${Utils.sanitizeHtmlForDisplay(columnType)}">📌 ${Utils.sanitizeHtmlForDisplay(Utils.truncateTextWithEllipsis(columnType, 25))}<span class="type-count">(${columnTasks.length})</span></span>`;
        html += '</span></h2>';
        html += '<div class="header-controls" onclick="event.stopPropagation()">';
        html += `<button onclick="TaskViewManager.toggleCompactViewForColumn('${Utils.escapeTextForSingleQuote(columnType)}')" title="${globalMinimized ? 'Expandir detalhes' : 'Minimizar detalhes'}">${globalMinimized ? '▲' : '▼'}</button>`;
        html += `<button onclick="TaskBusinessLogic.uncheckAllCompletedTasksInColumn('${Utils.escapeTextForSingleQuote(columnType)}')" title="Desmarcar completas">↻</button>`;
        html += `<button class="task-menu-btn" onclick="MenuSystem.toggleColumnMenu(event,'${Utils.escapeTextForSingleQuote(columnType)}')">⋯</button>`;
        html += '</div></div></div>';

        if (!isCollapsed) {
            html += '<div class="bg-slate-800/30 backdrop-blur-lg rounded-lg p-3 min-h-[200px] space-y-2 column-content">';
            if (columnTasks.length === 0) {
                html += '<div class="text-center text-slate-500 mt-10"><div class="text-3xl mb-1 opacity-30">📋</div><p class="text-xs">Nenhuma tarefa</p></div>';
            } else {
                columnTasks.forEach(task => {
                    html += this._buildTaskHTML(task);
                });
            }
            html += '</div>';
        }

        html += '</div>';
        return html;
    },
_buildTaskHTML(task) {
        const effectiveMinimized = (UIState.isCompactViewByColumn[task.columnType] && !task.wasUserToggled) ? true : !!task.isInCompactView;
        const visualStatus = RecurrenceManager.getTaskVisualStatus(task);
        const overdue = visualStatus.overdue;
        const dueToday = visualStatus.dueToday;
        const textColor = '#ffffff';
        const cardColor = task.cardColor || '#4f46e5';

        const tooltip = task.recurrenceType !== 'none' ? Utils.generateRecurrenceTooltip(task) : '';
        const recurrenceInfo = task.recurrenceType !== 'none' ? RecurrenceManager.getTaskRecurrenceInfo(task) : null;
        const recurrenceTitle = recurrenceInfo ? `${task.shouldAutoReset ? 'Auto-reset ativo. Clique para desativar.' : 'Auto-reset desativado. Clique para ativar.'} • ${recurrenceInfo.description}` : '';

        let cardClasses = 'backdrop-blur-xl rounded-lg p-3 shadow-xl transition-all task-card';
        if (task.isCompleted) cardClasses += ' opacity-60';
        if (effectiveMinimized) cardClasses += ' minimized !pb-2 !pt-2';
        if (overdue) cardClasses += ' overdue';
        else if (dueToday) cardClasses += ' due-today';

        if (PomodoroSystem.isRunning(task.id)) cardClasses += ' pomodoro-task-active';
        if (UIState.pomodoroTaskId !== null && UIState.pomodoroTaskId !== task.id) cardClasses += ' pomodoro-task-muted';

        if (task.isCompleted && visualStatus.isLocked) {
            cardClasses += ' completed-locked';
        } else if (task.isCompleted && visualStatus.isReadyForCycle) {
            cardClasses += ' ready-for-cycle';
        }

        // REMOVIDO: style="background-color:${task.cardColor}" do container principal
        let html = `<div data-task-id="${task.id}" draggable="true" ondragstart="DragDropSystem.handleTaskDragStart(event,${task.id})" ondragend="DragDropSystem.handleTaskDragEnd(event)" ondragover="DragDropSystem.handleTaskDragOver(event,${task.id})" ondragleave="DragDropSystem.handleTaskDragLeave(event)" ondrop="DragDropSystem.handleTaskDrop(event,${task.id})" class="${cardClasses} mb-2">`;

        if (task.description && task.description.trim()) {
            html += `<div class="task-description-hover-area" onmouseenter="DescriptionHoverManager.handleHoverStart(event, ${task.id})" onmouseleave="DescriptionHoverManager.handleHoverEnd(event, ${task.id})"></div>`;
        }

        html += '<div class="task-header mb-' + (effectiveMinimized ? '0' : '2') + '">';
        html += `<button onclick="TaskBusinessLogic.toggleTaskCompletion(${task.id})" class="w-4 h-4 rounded border-2 flex items-center justify-center flex-shrink-0" style="margin-top:2px; ${task.isCompleted ? 'background:#10b981;border-color:#10b981;' : 'border-color:#64748b;'}">${task.isCompleted ? '<span class="text-white text-xs">✓</span>' : ''}</button>`;
        html += `<div class="task-title" title="${Utils.sanitizeHtmlForDisplay(task.title)}">`;
        html += `<span class="text-sm font-medium ${task.isCompleted ? 'line-through opacity-60' : ''}" style="color:${textColor}">${Utils.sanitizeHtmlForDisplay(task.title)}</span>`;
        html += '</div>';

        // INSERIDO: Badge visual de cor
        html += `<span class="task-color-badge" style="background-color: ${cardColor};" title="Cor personalizada"></span>`;

        html += '<div class="task-controls" style="position:relative;">';
        html += '<div class="task-header-right">';

        if (task.isCompleted && visualStatus.isLocked && visualStatus.lockInfo) {
            const daysRemaining = visualStatus.lockInfo.daysRemaining;
            const lockText = daysRemaining === 0 ? 'Libera hoje' : daysRemaining === 1 ? 'Libera amanhã' : `Libera em ${daysRemaining}d`;
            html += `<span class="task-lock-badge" title="Tarefa travada até ${task.lockUntilDate}">🔒 ${lockText}</span>`;
        }

        html += '<div class="task-controls">';
        html += `<button onclick="TaskViewManager.toggleTaskCompactView(${task.id})" title="${effectiveMinimized ? 'Maximizar' : 'Minimizar'}" class="task-menu-btn">${effectiveMinimized ? '▲' : '▼'}</button>`;
        html += `<button class="task-menu-btn" onclick="MenuSystem.toggleTaskMenu(event,${task.id})">⋯</button>`;
        html += '</div></div></div></div>';

        if (PomodoroSystem.isRunning(task.id)) {
            html += `<div class="pomodoro-badge-live" title="Temporizador em andamento">🍅 ${PomodoroSystem.remainingLabel(task.id)}</div>`;
        }

        if (AppSettings.shouldShowTagManager && task.tags && task.tags.length > 0) {
            if (effectiveMinimized) {
                html += '<div class="task-tags-minimized">';
                task.tags.forEach(tag => { html += `<span class="tag">${Utils.sanitizeHtmlForDisplay(tag)}</span>`; });
                html += '</div>';
            } else {
                html += '<div class="task-tags-expanded">';
                task.tags.forEach(tag => { html += `<span class="tag">${Utils.sanitizeHtmlForDisplay(tag)}</span>`; });
                html += '</div>';
            }
        }

        if (!effectiveMinimized) {
            html += '<div class="task-details">';
            if (task.dueDate || task.recurrenceType !== 'none') {
                html += '<div class="bg-slate-700/30 rounded p-2 mb-2">';
                html += '<div class="flex items-center justify-between flex-wrap gap-2">';
                html += `<div class="text-xs">${Utils.formatDueDateForDisplay(task.dueDate)}</div>`;
                if (task.recurrenceType !== 'none' && !task.hasExplicitDate) {
                    html += '<div class="px-2 py-1 bg-purple-600/40 text-purple-200 rounded text-xs" title="Tarefa recorrente sem data fixa">🔄</div>';
                }
                html += '</div></div>';
            }

            if (task.recurrenceType !== 'none') {
                const recInfo = RecurrenceManager.getTaskRecurrenceInfo(task);
                if (task.isCompleted) {
                    if (visualStatus.isLocked && visualStatus.lockInfo) {
                        const daysText = visualStatus.lockInfo.daysRemaining === 0 ? 'hoje' :
                            visualStatus.lockInfo.daysRemaining === 1 ? 'amanhã' : `em ${visualStatus.lockInfo.daysRemaining} dias`;
                        html += `<div class="task-lock-indicator">🔒 Travada (libera ${daysText})</div>`;
                    }
                    if (task.expectedNextDueDate) {
                        html += `<div class="task-next-date"><span class="task-next-date-icon">📅</span> Próxima: ${Utils.formatDueDateForDisplay(task.expectedNextDueDate)}</div>`;
                    }
                }

                if (AppSettings.shouldShowRecurrenceStats) {
                    const stats = RecurrenceManager.getTaskRecurrenceStatistics(task);
                    if (stats.totalCompletions > 0) {
                        html += `<div class="recurrence-info-expanded">`;
                        html += `<div class="recurrence-info-title">📊 ${recInfo.description}`;
                        if (stats.lastCompletedCycle) {
                            html += ` <span class="recurrence-cycle-badge">Ciclo ${stats.lastCompletedCycle}</span>`;
                        }
                        html += `</div>`;
                        html += `<div class="recurrence-info-details">`;
                        html += `<div class="recurrence-info-stat"><span>Completada:</span><span>${stats.totalCompletions}x</span></div>`;
                        if (stats.anticipatedCompletions > 0) {
                            html += `<div class="recurrence-info-stat"><span>Antecipadas:</span><span>${stats.anticipatedCompletions}x</span></div>`;
                        }
                        if (stats.averageDaysEarly > 0) {
                            html += `<div class="recurrence-info-stat"><span>Média antecip.:</span><span>${stats.averageDaysEarly} dias</span></div>`;
                        }
                        html += `</div>`;
                        html += `<button onclick="TaskBusinessLogic.showTaskCompletionHistory(${task.id})" class="task-history-btn">📜 Ver Histórico Completo</button>`;
                        html += `</div>`;
                    }
                }

                const autoResetClass = task.shouldAutoReset ? '' : 'disabled';
                const autoResetIcon = task.shouldAutoReset ? '🔄' : '⏸️';
                const autoResetBaseTitle = task.shouldAutoReset ? 'Auto-reset ativo. Clique para desativar.' : 'Auto-reset desativado. Clique para ativar.';
                const autoResetTooltip = recurrenceInfo ? `${autoResetBaseTitle} • ${recurrenceInfo.description}` : autoResetBaseTitle;

                if (!AppSettings.shouldShowRecurrenceStats) {
                    html += `<div class="auto-reset-toggle-minimal ${autoResetClass}" onclick="TaskBusinessLogic.toggleTaskAutoReset(${task.id})" title="${Utils.sanitizeHtmlForDisplay(autoResetTooltip)}">`;
                    html += `<span class="auto-reset-icon">${autoResetIcon}</span>`;
                    html += `</div>`;
                } else {
                    const autoResetText = task.shouldAutoReset ? 'Auto-reset ativo' : 'Auto-reset desativado';
                    html += `<div class="auto-reset-toggle ${autoResetClass}" onclick="TaskBusinessLogic.toggleTaskAutoReset(${task.id})" title="${Utils.sanitizeHtmlForDisplay(autoResetTooltip)}">`;
                    html += `<span class="auto-reset-icon">${autoResetIcon}</span>`;
                    html += `<span class="auto-reset-label">${autoResetText}</span>`;
                    html += `</div>`;
                }
            }

            if (task.subtasks && task.subtasks.length > 0) {
                html += '<div class="mb-2 space-y-1">';
                task.subtasks.forEach(subtask => {
                    const subText = subtask.isLink ?
                        `<a href="${subtask.url || (subtask.text.match(/^https?:\/\//i) ? subtask.text : 'https://' + subtask.text)}" target="_blank" rel="noopener noreferrer" class="text-blue-400 underline" onclick="event.stopPropagation()">${Utils.sanitizeHtmlForDisplay(subtask.text)}</a>` :
                        Utils.sanitizeHtmlForDisplay(subtask.text);
                    html += `<div class="subtask-card bg-slate-700/20 rounded p-1" draggable="true" data-sub-id="${subtask.id}" ondragstart="DragDropSystem.handleSubtaskDragStart(event,${task.id},${subtask.id})" ondragend="DragDropSystem.handleSubtaskDragEnd(event)" ondragover="DragDropSystem.handleSubtaskDragOver(event,${task.id},${subtask.id})" ondrop="DragDropSystem.handleSubtaskDrop(event,${task.id},${subtask.id})">`;
                    html += '<div class="flex items-center gap-2">';
                    html += `<button onclick="SubtaskManager.toggleSubtaskCompletion(${task.id},${subtask.id})" class="w-3 h-3 rounded border flex items-center justify-center ${subtask.isCompleted ? 'bg-green-500 border-green-500' : 'border-slate-500'}" style="margin-right:6px;">${subtask.isCompleted ? '<span class="text-white text-xs">✓</span>' : ''}</button>`;
                    html += `<div class="text-xs flex-1 break-all ${subtask.isCompleted ? 'line-through opacity-60' : ''}" style="color:${textColor}">${subText}</div>`;
                    html += '<div class="flex gap-1">';
                    html += `<button class="subtask-overflow-btn task-menu-btn" title="Opções" onclick="MenuSystem.toggleSubtaskMenu(event,${task.id},${subtask.id})">⋯</button>`;
                    html += '</div></div></div>';
                });
                html += '</div>';
            }

            html += `<button onclick="SubtaskManager.createSubtask(${task.id})" class="cosmic-btn-small w-full">+ Adicionar subitem</button>`;

            const completedSubtasks = task.subtasks ? task.subtasks.filter(subtask => subtask.isCompleted).length : 0;
            const totalSubtasks = task.subtasks ? task.subtasks.length : 0;
            if (totalSubtasks > 0) {
                html += `<div class="flex items-center gap-1.5 mt-2"><span class="text-slate-400 text-xs px-2 py-0.5 bg-slate-700 rounded-full">${completedSubtasks}/${totalSubtasks}</span></div>`;
            }
            html += '</div>';
        }

        html += '</div>';
        return html;
    },

    // ---- Métodos auxiliares ----
    _cleanupEventListeners() {
        if (this._globalClickListener) {
            document.removeEventListener('click', this._globalClickListener);
            this._globalClickListener = null;
        }
        if (this._pageTitleListener) {
            const titleEl = document.getElementById('page-title');
            if (titleEl) titleEl.removeEventListener('click', this._pageTitleListener);
            this._pageTitleListener = null;
        }
    },

    _attachEventListeners() {
        this._cleanupEventListeners();
        const pageTitleElement = document.getElementById('page-title');
        if (pageTitleElement) {
            this._pageTitleListener = this.updatePageTitle.bind(this);
            pageTitleElement.addEventListener('click', this._pageTitleListener);
        }
        this._globalClickListener = (e) => {
            if (e.target.closest('.task-menu, .subtask-menu, .type-menu, .modal-dialog')) return;
            const hadOpenMenu = UIState.openMenuInstances.taskMenu.id !== null ||
                               UIState.openMenuInstances.subtaskMenu.taskId !== null ||
                               UIState.openMenuInstances.columnMenu.columnType !== null;
            UIState.openMenuInstances.taskMenu.id = null;
            UIState.openMenuInstances.subtaskMenu = { taskId: null, subId: null, coords: { top: 0, left: 0 } };
            UIState.openMenuInstances.columnMenu = { columnType: null, coords: { top: 0, left: 0 } };
            if (hadOpenMenu) MenuSystem.renderAllMenus();
        };
        document.addEventListener('click', this._globalClickListener);
    },

    toggleColumnCollapsedState(columnType) {
        UIState.collapsedColumnsByType[columnType] = !UIState.collapsedColumnsByType[columnType];
        StorageManager.save();
        EventBus.emit('render:required');
    },

    async updateColumnTypeName(oldColumnType) {
        const newColumnType = await ModalManager.prompt('Editar Tipo da Coluna', 'Nome do tipo da coluna', oldColumnType);
        if (!newColumnType || !newColumnType.trim() || newColumnType.trim() === oldColumnType) return;
        const trimmed = newColumnType.trim();
        if (Utils.getAllColumnTypesAcrossProfiles().includes(trimmed) && trimmed !== oldColumnType) {
            const confirmed = await ModalManager.confirm('Mesclar Tipos', 'O tipo "' + trimmed + '" já existe. Deseja mesclar as tarefas?');
            if (!confirmed) return;
        }
        TaskState.tasks = TaskState.tasks.map(task =>
            task.columnType === oldColumnType ? Object.assign({}, task, { columnType: trimmed }) : task
        );
        for (let i = 0; i < TaskState.columnTypeOrder.length; i++) {
            if (TaskState.columnTypeOrder[i] === oldColumnType) TaskState.columnTypeOrder[i] = trimmed;
        }
        TaskState.columnTypeOrder = Array.from(new Set(TaskState.columnTypeOrder));
        if (UIState.collapsedColumnsByType[oldColumnType] !== undefined) {
            UIState.collapsedColumnsByType[trimmed] = UIState.collapsedColumnsByType[oldColumnType];
            delete UIState.collapsedColumnsByType[oldColumnType];
        }
        if (UIState.isCompactViewByColumn[oldColumnType] !== undefined) {
            UIState.isCompactViewByColumn[trimmed] = UIState.isCompactViewByColumn[oldColumnType];
            delete UIState.isCompactViewByColumn[oldColumnType];
        }
        if (UIState.columnWidths && UIState.columnWidths[oldColumnType] !== undefined) {
            UIState.columnWidths[trimmed] = UIState.columnWidths[oldColumnType];
            delete UIState.columnWidths[oldColumnType];
        }
        StorageManager.save();
        EventBus.emit('render:required');
    },

    async deleteColumnType(columnType) {
        const tasksOfType = TaskState.tasks.filter(task => task.columnType === columnType);
        if (tasksOfType.length > 0) {
            const confirmed = await ModalManager.confirm('Excluir Tipo da Coluna', `O tipo "${columnType}" possui ${tasksOfType.length} tarefa(s). Deseja excluir o tipo e todas as suas tarefas?`);
            if (!confirmed) return;
        }
        const snapshotTasks = JSON.parse(JSON.stringify(tasksOfType));
        const currentOrder = [...TaskState.columnTypeOrder];
        const collapsedSnapshot = { ...UIState.collapsedColumnsByType };
        const compactSnapshot = { ...UIState.isCompactViewByColumn };
        const widthSnapshot = { ...UIState.columnWidths };
        UndoManager.push({
            label: 'Excluir coluna',
            undo: () => {
                TaskState.tasks = [...TaskState.tasks, ...snapshotTasks];
                TaskState.columnTypeOrder = currentOrder;
                UIState.collapsedColumnsByType = collapsedSnapshot;
                UIState.isCompactViewByColumn = compactSnapshot;
                UIState.columnWidths = widthSnapshot;
                StorageManager.save(true);
                EventBus.emit('render:required');
            }
        });
        TaskState.tasks = TaskState.tasks.filter(task => task.columnType !== columnType);
        TaskState.columnTypeOrder = TaskState.columnTypeOrder.filter(t => t !== columnType);
        delete UIState.collapsedColumnsByType[columnType];
        delete UIState.isCompactViewByColumn[columnType];
        if (UIState.columnWidths) delete UIState.columnWidths[columnType];
        StorageManager.save();
        EventBus.emit('render:required');
    },

    async setColumnWidth(columnType) {
        const current = ColumnResizeSystem.getWidth(columnType);
        const input = await ModalManager.prompt(
            'Largura da coluna',
            'Digite a largura em pixels (220 a 900)',
            String(current)
        );
        if (typeof input !== 'string') return;
        const trimmed = input.trim().replace(/px$/i, '');
        if (!trimmed) return;
        const parsed = parseInt(trimmed, 10);
        if (!Number.isFinite(parsed)) {
            await ModalManager.alert('Erro', 'Use um número válido, por exemplo 300.');
            return;
        }
        ColumnResizeSystem.applyWidth(columnType, parsed, true);
    },

    resetColumnWidth(columnType) {
        ColumnResizeSystem.resetWidth(columnType);
    },

    async updatePageTitle() {
        const newTitle = await ModalManager.prompt('Editar Título da Página', 'Título da página', FilterState.pageTitle);
        if (!newTitle || !newTitle.trim()) return;
        FilterState.pageTitle = newTitle.trim();
        StorageManager.save();
        EventBus.emit('render:required');
    },

    displaySettingsModal() {
        let content = '<div class="space-y-2">';

        content += '<div class="settings-toggle">';
        content += '<span class="text-slate-300">Mostrar Alertas</span>';
        content += '<label class="toggle-switch">';
        content += `<input type="checkbox" ${AppSettings.shouldShowAlerts ? 'checked' : ''} onchange="Renderer.updateAlertsSetting(this.checked)">`;
        content += '<span class="toggle-slider"></span>';
        content += '</label></div>';

        content += '<div class="settings-toggle">';
        content += '<span class="text-slate-300">Sistema de Tags</span>';
        content += '<label class="toggle-switch">';
        content += `<input type="checkbox" ${AppSettings.shouldShowTagManager ? 'checked' : ''} onchange="Renderer.updateTagManagerSetting(this.checked)">`;
        content += '<span class="toggle-slider"></span>';
        content += '</label></div>';

        content += '<div class="settings-toggle">';
        content += '<span class="text-slate-300">Mostrar Filtros de Tag</span>';
        content += '<label class="toggle-switch">';
        content += `<input type="checkbox" ${AppSettings.shouldShowTagFilters ? 'checked' : ''} onchange="Renderer.updateTagFiltersSetting(this.checked)">`;
        content += '<span class="toggle-slider"></span>';
        content += '</label></div>';

        content += '<div class="settings-toggle">';
        content += '<span class="text-slate-300">Mostrar Estatísticas de Recorrência</span>';
        content += '<label class="toggle-switch">';
        content += `<input type="checkbox" ${AppSettings.shouldShowRecurrenceStats ? 'checked' : ''} onchange="Renderer.updateRecurrenceStatsSetting(this.checked)">`;
        content += '<span class="toggle-slider"></span>';
        content += '</label></div>';

        // Backup section
        content += '<div class="backup-section">';
        content += '<div class="backup-section-title">💾 Sistema de Backup</div>';
        const lastBackupInfo = BackupManager.getLastBackupInfo();
        if (lastBackupInfo) {
            const timeAgo = Math.round((Date.now() - lastBackupInfo.date) / 60000);
            content += `<div class="backup-info">📅 Último backup automático: ${timeAgo < 1 ? 'agora' : timeAgo + ' min atrás'}</div>`;
        }
        content += '<div class="backup-buttons">';
        content += '<button onclick="BackupManager.exportToFile()" class="backup-btn primary">📥 Exportar Dados</button>';
        content += '<button onclick="BackupManager.importFromFile()" class="backup-btn">📤 Importar Dados</button>';
        content += '<button onclick="BackupManager.restoreAutoBackup()" class="backup-btn">🔄 Restaurar Auto-Backup</button>';
        content += '</div>';
        content += '<div class="backup-info">💡 <strong>Dica:</strong> Salve o arquivo exportado no Google Drive, Dropbox ou email para backup seguro.</div>';
        content += '</div>';

        // Informações do sistema
        content += '<div class="settings-group">';
        content += '<h3 class="text-slate-300 font-bold text-sm mb-2">📊 Informações do Sistema</h3>';
        const systemStatus = Utils.getCompleteSystemStatus();
        content += '<div class="bg-slate-700/30 rounded p-3 space-y-2">';
        content += `<div class="text-xs text-slate-400">Última manutenção: <span class="text-slate-300">${systemStatus.lastMaintenance}</span></div>`;
        content += `<div class="text-xs text-slate-400">Perfil atual: <span class="text-slate-300">${systemStatus.currentProfile}</span></div>`;
        content += `<div class="text-xs text-slate-400">Total de perfis: <span class="text-slate-300">${systemStatus.totalProfiles}</span></div>`;
        content += `<div class="text-xs text-slate-400">Tarefas recorrentes: <span class="text-slate-300">${systemStatus.recurrenceSummary.total}</span></div>`;
        if (systemStatus.tasksNeedingAttention.overdue > 0) {
            content += `<div class="text-xs text-red-400">⚠️ ${systemStatus.tasksNeedingAttention.overdue} tarefa(s) vencida(s)</div>`;
        }
        if (systemStatus.tasksNeedingAttention.completedLocked > 0) {
            content += `<div class="text-xs text-blue-400">🔒 ${systemStatus.tasksNeedingAttention.completedLocked} tarefa(s) travada(s)</div>`;
        }
        content += '</div>';
        content += '</div></div>';

        ModalManager.createModal('Configurações', content, [
            { text: 'Fechar', primary: true, action: () => true }
        ]);
    },

    updateTagManagerSetting(checked) {
        AppSettings.shouldShowTagManager = checked;
        StorageManager.save();
        EventBus.emit('render:required');
    },
    updateTagFiltersSetting(checked) {
        AppSettings.shouldShowTagFilters = checked;
        StorageManager.save();
        EventBus.emit('render:required');
    },
    updateAlertsSetting(checked) {
        AppSettings.shouldShowAlerts = checked;
        StorageManager.save();
        EventBus.emit('render:required');
    },
    updateRecurrenceStatsSetting(checked) {
        AppSettings.shouldShowRecurrenceStats = checked;
        StorageManager.save();
        EventBus.emit('render:required');
    },

};

window.NotificationSystem = NotificationSystem;
window.ModalManager = ModalManager;
window.ColumnResizeSystem = ColumnResizeSystem;
window.Renderer = Renderer;