// js/features.js
// Undo, busca, calendário e pomodoro

const UndoManager = {
    stack: [],
    MAX: 5,

    push(action) {
        if (!action || typeof action.undo !== 'function') return;
        this.stack.push(action);
        if (this.stack.length > this.MAX) this.stack.shift();
    },

    canUndo() {
        return this.stack.length > 0;
    },

    snapshotTask(task) {
        return JSON.parse(JSON.stringify(task));
    },

    restoreTask(snapshot) {
        if (!snapshot) return;
        const index = TaskState.tasks.findIndex(t => t.id === snapshot.id);
        if (index === -1) TaskState.tasks.push(snapshot);
        else TaskState.tasks[index] = snapshot;
        StorageManager.save(true);
        EventBus.emit('render:required');
    },

    undo() {
        const action = this.stack.pop();
        if (!action) {
            NotificationSystem.show('Nada para desfazer', 1500);
            return;
        }
        try {
            action.undo();
            NotificationSystem.show('Desfeito: ' + (action.label || 'ação'), 2000);
        } catch (error) {
            console.error('[UndoManager]', error);
            NotificationSystem.show('Não foi possível desfazer', 2000);
        }
    }
};

const SearchSystem = {
    taskMatches(task, query) {
        if (!query) return true;
        const q = query.toLowerCase().trim();
        if (!q) return true;
        const hay = [
            task.title,
            task.description,
            task.columnType,
            ...(Array.isArray(task.tags) ? task.tags : []),
            ...((task.subtasks || []).map(s => s.text))
        ].join(' ').toLowerCase();
        return hay.includes(q);
    },

    matchesDate(task, dateFilter) {
        if (!dateFilter) return true;
        return task.dueDate === dateFilter;
    },

    findAcrossProfiles(query, dateFilter) {
        const results = [];
        if (!query && !dateFilter) return results;
        for (const profile in TaskState.profiles) {
            (TaskState.profiles[profile] || []).forEach(task => {
                if (!this.taskMatches(task, query)) return;
                if (!this.matchesDate(task, dateFilter)) return;
                results.push({ ...task, __profile: profile });
            });
        }
        return results;
    },

    onInput(value) {
        FilterState.searchQuery = value;
        DebounceManager.scheduleRender('full', 120);
    },

    clear() {
        FilterState.searchQuery = '';
        FilterState.dateFilter = null;
        EventBus.emit('render:required');
        requestAnimationFrame(() => {
            const input = document.getElementById('global-search-input');
            if (input) input.focus();
        });
    },

    focusInput() {
        const input = document.getElementById('global-search-input');
        if (input) {
            input.focus();
            input.select();
        }
    },

    goToResult(profile, taskId) {
        if (profile && profile !== TaskState.currentProfile) {
            ProfileManager.switchProfile(profile);
        }
        setTimeout(() => {
            const el = document.querySelector(`[data-task-id="${taskId}"]`);
            if (!el) return;
            el.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'center' });
            el.classList.add('task-search-flash');
            setTimeout(() => el.classList.remove('task-search-flash'), 1600);
        }, 80);
    }
};

const CalendarSystem = {
    toggle() {
        if (UIState.showCalendar) {
            this.close();
            return;
        }
        UIState.showCalendar = true;
        this.openModal();
    },

    openModal() {
        ModalManager.createModal('Calendário', `<div id="calendar-modal-content">${this.renderHTML()}</div>`, [
            { text: 'Fechar', primary: false, action: () => true }
        ]);
        if (ModalManager.currentModal) {
            ModalManager.currentModal.classList.add('calendar-modal-overlay');
            ModalManager.currentModal.querySelector('.modal-dialog').classList.add('calendar-modal-dialog');
        }
    },

    close() {
        UIState.showCalendar = false;
        if (ModalManager.currentModal) ModalManager.closeModal();
    },

    refreshModal() {
        const content = document.getElementById('calendar-modal-content');
        if (content) content.innerHTML = this.renderHTML();
    },

    shiftMonth(delta) {
        UIState.calendarMonthOffset = (UIState.calendarMonthOffset || 0) + delta;
        this.refreshModal();
    },

    resetMonth() {
        UIState.calendarMonthOffset = 0;
        this.refreshModal();
    },

    _visibleMonth() {
        const base = new Date();
        base.setDate(1);
        base.setMonth(base.getMonth() + (UIState.calendarMonthOffset || 0));
        return { year: base.getFullYear(), month: base.getMonth() };
    },

    _dueMap() {
        const map = {};
        for (const profile in TaskState.profiles) {
            (TaskState.profiles[profile] || []).forEach(task => {
                if (!task.dueDate || task.isCompleted) return;
                if (!map[task.dueDate]) map[task.dueDate] = { count: 0, overdue: false, today: false };
                map[task.dueDate].count += 1;
                if (Utils.isDateOverdue(task.dueDate)) map[task.dueDate].overdue = true;
                if (Utils.isDateDueToday(task.dueDate)) map[task.dueDate].today = true;
            });
        }
        return map;
    },

    selectDay(dateString) {
        if (FilterState.dateFilter === dateString) {
            FilterState.dateFilter = null;
        } else {
            FilterState.dateFilter = dateString;
        }
        this.refreshModal();
        EventBus.emit('render:required');
    },

    renderHTML() {
        if (!UIState.showCalendar) return '';
        const { year, month } = this._visibleMonth();
        const dueMap = this._dueMap();
        const first = new Date(year, month, 1);
        const startWeekday = first.getDay();
        const daysInMonth = new Date(year, month + 1, 0).getDate();
        const monthName = first.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
        const today = Utils.getTodayAsString();

        let html = '<div class="mini-calendar">';
        html += '<div class="mini-calendar-header">';
        html += '<button class="cosmic-btn-small" onclick="CalendarSystem.shiftMonth(-1)" title="Mês anterior">‹</button>';
        html += `<button class="mini-calendar-title" onclick="CalendarSystem.resetMonth()" title="Voltar para o mês atual">${monthName}</button>`;
        html += '<button class="cosmic-btn-small" onclick="CalendarSystem.shiftMonth(1)" title="Próximo mês">›</button>';
        html += '</div>';
        html += '<div class="mini-calendar-weekdays">';
        ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'].forEach(d => {
            html += `<span>${d}</span>`;
        });
        html += '</div><div class="mini-calendar-grid">';

        for (let i = 0; i < startWeekday; i++) html += '<span class="mini-cal-empty"></span>';
        for (let day = 1; day <= daysInMonth; day++) {
            const dateString = Utils.formatDateAsYYYYMMDD(new Date(year, month, day));
            const info = dueMap[dateString];
            const classes = ['mini-cal-day'];
            if (dateString === today) classes.push('is-today');
            if (FilterState.dateFilter === dateString) classes.push('is-selected');
            if (info) {
                classes.push('has-tasks');
                if (info.overdue) classes.push('is-overdue');
                else if (info.today) classes.push('is-due-today');
            }
            const title = info ? `${info.count} tarefa(s)` : dateString;
            html += `<button class="${classes.join(' ')}" onclick="CalendarSystem.selectDay('${dateString}')" title="${title}">`;
            html += `<span>${day}</span>`;
            if (info) html += `<span class="mini-cal-dot"></span>`;
            html += '</button>';
        }
        html += '</div></div>';
        return html;
    }
};

const PomodoroSystem = {
    activeTaskId: null,
    endsAt: null,
    interval: null,
    remainingSeconds: 0,

    minutes() {
        const n = parseInt(AppSettings.pomodoroMinutes, 10);
        return Number.isFinite(n) && n >= 1 && n <= 120 ? n : 25;
    },

    isRunning(taskId) {
        return this.activeTaskId === taskId && this.endsAt > Date.now();
    },

    format(seconds) {
        const m = Math.floor(seconds / 60);
        const s = seconds % 60;
        return String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
    },

    remainingLabel(taskId) {
        if (!this.isRunning(taskId)) return '';
        return this.format(Math.max(0, Math.ceil((this.endsAt - Date.now()) / 1000)));
    },

    async startOrStop(taskId) {
        if (this.activeTaskId === taskId) {
            this.stop(false);
            NotificationSystem.show('Temporizador pausado', 1500);
            EventBus.emit('render:required');
            return;
        }
        if (this.activeTaskId) this.stop(false);
        const current = this.minutes();
        const input = await ModalManager.prompt(
            'Temporizador',
            'Minutos (1 a 120)',
            String(current)
        );
        if (typeof input !== 'string') return;
        const parsed = parseInt(input.trim(), 10);
        if (!Number.isFinite(parsed) || parsed < 1 || parsed > 120) {
            await ModalManager.alert('Erro', 'Use um número entre 1 e 120.');
            return;
        }
        AppSettings.pomodoroMinutes = parsed;
        StorageManager.save();
        UIState.pomodoroTaskId = taskId;
        this.activeTaskId = taskId;
        this.endsAt = Date.now() + parsed * 60 * 1000;
        this.remainingSeconds = parsed * 60;
        this._clearInterval();
        this.interval = setInterval(() => this._tick(), 250);
        NotificationSystem.show(`Temporizador de ${parsed} min iniciado`, 2000);
        EventBus.emit('render:required');
    },

    _tick() {
        if (!this.activeTaskId || !this.endsAt) return;
        const left = Math.max(0, Math.ceil((this.endsAt - Date.now()) / 1000));
        this.remainingSeconds = left;
        const badge = document.querySelector('.pomodoro-badge-live');
        if (badge) badge.textContent = this.format(left);
        if (left <= 0) this.complete();
    },

    complete() {
        const taskId = this.activeTaskId;
        const minutes = this.minutes();
        this.stop(false);
        if (taskId) this._logSession(taskId, minutes);
        this._beep();
        const task = TaskDataManager.getTaskById(taskId);
        NotificationSystem.show(`Sessão concluída${task ? ': ' + task.title : ''}`, 4000);
        EventBus.emit('render:required');
    },

    stop(shouldRender = true) {
        this._clearInterval();
        this.activeTaskId = null;
        this.endsAt = null;
        this.remainingSeconds = 0;
        UIState.pomodoroTaskId = null;
        if (shouldRender) EventBus.emit('render:required');
    },

    _clearInterval() {
        if (this.interval) {
            clearInterval(this.interval);
            this.interval = null;
        }
    },

    _logSession(taskId, minutes) {
        const task = TaskDataManager.getTaskById(taskId);
        if (!task) return;
        const sessions = Array.isArray(task.pomodoroSessions) ? task.pomodoroSessions.slice() : [];
        sessions.push({
            completedAt: new Date().toISOString(),
            minutes
        });
        TaskDataManager.updateTask(taskId, { pomodoroSessions: sessions }, false);
        StorageManager.save(true);
    },

    _beep() {
        try {
            const ctx = new (window.AudioContext || window.webkitAudioContext)();
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = 'sine';
            osc.frequency.value = 880;
            gain.gain.value = 0.08;
            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.start();
            setTimeout(() => {
                osc.stop();
                ctx.close();
            }, 450);
        } catch (error) {
            console.warn('[Pomodoro] Som indisponível', error);
        }
    }
};

window.UndoManager = UndoManager;
window.SearchSystem = SearchSystem;
window.CalendarSystem = CalendarSystem;
window.PomodoroSystem = PomodoroSystem;
