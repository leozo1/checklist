// js/storage.js

const StorageManager = {
    load() {
        try {
            TaskState.profiles = JSON.parse(localStorage.getItem('profiles') || '{"Principal":[]}');
            TaskState.currentProfile = localStorage.getItem('currentProfile') || 'Principal';
            UIState.collapsedColumnsByType = JSON.parse(localStorage.getItem('collapsedColumns') || '{}');
            UIState.isCompactViewByColumn = JSON.parse(localStorage.getItem('tasksMinimizedColumns') || '{}');
            UIState.columnWidths = this._sanitizeColumnWidths(JSON.parse(localStorage.getItem('columnWidths') || '{}'));
            TaskState.columnTypeOrder = JSON.parse(localStorage.getItem('typeOrder') || '[]');
            FilterState.pageTitle = localStorage.getItem('pageTitle') || 'Checklist';

            const savedSettings = localStorage.getItem('checklist-settings');
            if (savedSettings) {
                const saved = JSON.parse(savedSettings);
                AppSettings.shouldShowTagManager = saved.shouldShowTagManager !== undefined ? saved.shouldShowTagManager : AppSettings.shouldShowTagManager;
                AppSettings.shouldShowAlerts = saved.shouldShowAlerts !== undefined ? saved.shouldShowAlerts : AppSettings.shouldShowAlerts;
                AppSettings.shouldShowTagFilters = saved.shouldShowTagFilters !== undefined ? saved.shouldShowTagFilters : AppSettings.shouldShowTagFilters;
                AppSettings.availableTags = saved.availableTags || AppSettings.availableTags;
                AppSettings.shouldShowRecurrenceStats = saved.shouldShowRecurrenceStats !== undefined ? saved.shouldShowRecurrenceStats : false;
                AppSettings.tagFilterMode = saved.tagFilterMode || 'OR';
                const pomodoroMinutes = parseInt(saved.pomodoroMinutes, 10);
                AppSettings.pomodoroMinutes = Number.isFinite(pomodoroMinutes) && pomodoroMinutes >= 1 && pomodoroMinutes <= 120
                    ? pomodoroMinutes
                    : 25;
            }

            const savedTags = localStorage.getItem('checklist-tags');
            if (savedTags) {
                AppSettings.availableTags = JSON.parse(savedTags);
            }

            if (!TaskState.profiles[TaskState.currentProfile]) {
                TaskState.profiles[TaskState.currentProfile] = [];
            }
            this.validateLoadedData();
        } catch (e) {
            console.error('Erro ao carregar dados:', e);
            this.recoverFromCorruption();
        }
    },

    _sanitizeColumnWidths(raw) {
        const cleaned = {};
        if (!raw || typeof raw !== 'object') return cleaned;
        Object.keys(raw).forEach(key => {
            const n = parseInt(raw[key], 10);
            if (Number.isFinite(n) && n >= 180 && n <= 1200) cleaned[key] = n;
        });
        return cleaned;
    },

    validateLoadedData() {
        if (!TaskState.tasks || !Array.isArray(TaskState.tasks)) {
            TaskState.tasks = [];
        }
        if (!TaskState.profiles || typeof TaskState.profiles !== 'object') {
            TaskState.profiles = {'Principal': []};
        }
        TaskState.tasks = TaskState.tasks.filter(task => {
            return task && task.id && task.title && task.columnType;
        });
    },

    recoverFromCorruption() {
        console.warn('Recuperando de dados corrompidos...');
        TaskState.tasks = [];
        TaskState.profiles = {'Principal': []};
        TaskState.currentProfile = 'Principal';
        this.save(true);
    },

    validateDataSize() {
        const data = JSON.stringify(TaskState);
        const sizeInMB = new Blob([data]).size / (1024 * 1024);
        if (sizeInMB > 10) {
            console.warn(`Dados muito grandes: ${sizeInMB.toFixed(2)}MB`);
            DataOptimizationManager.performAutomaticCleanup();
            return false;
        }
        return true;
    },

    _saveTimeout: null,

    save(immediate = false) {
        if (immediate) {
            this.saveImmediate();
            return;
        }
        if (this._saveTimeout) {
            clearTimeout(this._saveTimeout);
        }
        this._saveTimeout = setTimeout(() => {
            this._doSave();
            this._saveTimeout = null;
        }, 300);
    },

    saveImmediate() {
        if (this._saveTimeout) {
            clearTimeout(this._saveTimeout);
            this._saveTimeout = null;
        }
        this._doSave();
    },

    flushSave() {
        this.saveImmediate();
    },

    _doSave() {
        if (!this.validateDataSize()) {
            NotificationSystem.show('⚠️ Dados muito grandes, limpando...', 3000);
        }
        try {
            TaskState.profiles[TaskState.currentProfile] = TaskState.tasks;
            localStorage.setItem('profiles', JSON.stringify(TaskState.profiles));
            localStorage.setItem('currentProfile', TaskState.currentProfile);
            localStorage.setItem('collapsedColumns', JSON.stringify(UIState.collapsedColumnsByType));
            localStorage.setItem('tasksMinimizedColumns', JSON.stringify(UIState.isCompactViewByColumn));
            localStorage.setItem('columnWidths', JSON.stringify(UIState.columnWidths || {}));
            localStorage.setItem('typeOrder', JSON.stringify(TaskState.columnTypeOrder));
            localStorage.setItem('pageTitle', FilterState.pageTitle);
            localStorage.setItem('checklist-settings', JSON.stringify(AppSettings));
            localStorage.setItem('checklist-tags', JSON.stringify(AppSettings.availableTags));
            document.title = FilterState.pageTitle;
        } catch (e) {
            console.error('❌ Erro ao salvar dados:', e);
            if (e.name === 'QuotaExceededError') {
                NotificationSystem.show('❌ Armazenamento cheio! Execute limpeza em Configurações', 5000);
                const cleaned = DataOptimizationManager.performAutomaticCleanup();
                if (cleaned && Object.values(cleaned).some(c => c > 0)) {
                    try {
                        localStorage.setItem('profiles', JSON.stringify(TaskState.profiles));
                        NotificationSystem.show('✅ Limpeza automática realizada com sucesso', 3000);
                    } catch (retryError) {
                        console.error('❌ Falha mesmo após limpeza:', retryError);
                        if (confirm('Armazenamento crítico! Deseja exportar seus dados como backup?')) {
                            this.exportBackup();
                        }
                    }
                }
            }
        }
    },

    exportBackup() {
        try {
            const backup = {
                version: '2.0',
                timestamp: new Date().toISOString(),
                profiles: TaskState.profiles,
                settings: AppSettings,
                columnOrder: TaskState.columnTypeOrder,
                stickyNotes: JSON.parse(localStorage.getItem('sticky-notes') || '[]'),
                uiState: {
                    collapsedColumns: UIState.collapsedColumnsByType,
                    compactViewColumns: UIState.isCompactViewByColumn,
                    columnWidths: UIState.columnWidths
                }
            };
            const dataStr = JSON.stringify(backup, null, 2);
            const blob = new Blob([dataStr], { type: 'application/json' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `checklist-backup-${Date.now()}.json`;
            a.click();
            URL.revokeObjectURL(url);
            NotificationSystem.show('✅ Backup exportado com sucesso', 3000);
        } catch (error) {
            console.error('❌ Erro ao exportar backup:', error);
            NotificationSystem.show('❌ Falha ao exportar backup', 3000);
        }
    },

    validateAndRepairData() {
        console.log('[StorageManager] Validando e reparando dados...');
        try {
            if (!TaskState.tasks || !Array.isArray(TaskState.tasks)) TaskState.tasks = [];
            if (!TaskState.profiles || typeof TaskState.profiles !== 'object') TaskState.profiles = { 'Principal': [] };
            if (!TaskState.columnTypeOrder || !Array.isArray(TaskState.columnTypeOrder)) TaskState.columnTypeOrder = [];
            TaskState.tasks = TaskState.tasks.filter(task => {
                if (!task || typeof task !== 'object') return false;
                if (!task.id || !task.title || !task.columnType) return false;
                task.isCompleted = !!task.isCompleted;
                task.subtasks = Array.isArray(task.subtasks) ? task.subtasks : [];
                task.tags = Array.isArray(task.tags) ? task.tags : [];
                return true;
            });
            console.log('[StorageManager] Dados validados e reparados');
            return true;
        } catch (error) {
            console.error('[StorageManager] Erro na validação de dados:', error);
            this.recoverFromCorruption();
            return false;
        }
    }
};

window.StorageManager = StorageManager;