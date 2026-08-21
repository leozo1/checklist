// js/backup.js
// ===== DATA OPTIMIZATION MANAGER =====
const DataOptimizationManager = {
    MAX_TASKS_PER_COLUMN: 500,
    MAX_HISTORY_ENTRIES: 100,
    MAX_SUBTASKS_PER_TASK: 50,
    CLEANUP_INTERVAL: 24 * 60 * 60 * 1000,
    MAX_STORAGE_SIZE: 5 * 1024 * 1024,

    init() {
        setInterval(() => this.performAutomaticCleanup(), this.CLEANUP_INTERVAL);
        this.checkSystemHealth();
        console.log('[DataOptimizationManager] Inicializado');
    },

    checkSystemHealth() {
        const health = { totalTasks: TaskState.tasks.length, columns: {}, needsCleanup: false, warnings: [] };
        const tasksByColumn = {};
        TaskState.tasks.forEach(task => {
            if (!tasksByColumn[task.columnType]) tasksByColumn[task.columnType] = [];
            tasksByColumn[task.columnType].push(task);
        });
        for (const [columnType, tasks] of Object.entries(tasksByColumn)) {
            health.columns[columnType] = {
                count: tasks.length,
                isOverLimit: tasks.length > this.MAX_TASKS_PER_COLUMN,
                hasLargeTasks: tasks.some(task =>
                    (task.subtasks && task.subtasks.length > this.MAX_SUBTASKS_PER_TASK) ||
                    (task.completionHistory && task.completionHistory.length > this.MAX_HISTORY_ENTRIES)
                )
            };
            if (health.columns[columnType].isOverLimit) {
                health.warnings.push(`Coluna "${columnType}" tem ${tasks.length} tarefas (limite: ${this.MAX_TASKS_PER_COLUMN})`);
                health.needsCleanup = true;
            }
        }
        const storageSize = this.calculateStorageSize();
        if (storageSize > this.MAX_STORAGE_SIZE) {
            health.warnings.push(`Dados muito grandes: ${(storageSize / 1024 / 1024).toFixed(2)}MB (limite: ${this.MAX_STORAGE_SIZE / 1024 / 1024}MB)`);
            health.needsCleanup = true;
        }
        console.log('[DataOptimizationManager] Saúde do sistema:', health);
        return health;
    },

    performAutomaticCleanup() {
        console.log('[DataOptimizationManager] Executando limpeza automática...');
        const results = { historyEntriesRemoved: 0, oldTasksArchived: 0, duplicatesRemoved: 0, optimizedTasks: 0 };
        try {
            results.historyEntriesRemoved = this.cleanupOldHistory();
            results.duplicatesRemoved = this.removeDuplicateTasks();
            results.optimizedTasks = this.optimizeLargeTasks();
            if (Object.values(results).some(count => count > 0)) {
                StorageManager.save();
                console.log('[DataOptimizationManager] Limpeza concluída:', results);
                const totalChanges = Object.values(results).reduce((sum, count) => sum + count, 0);
                if (totalChanges > 10) NotificationSystem.show(`🧹 Otimização: ${totalChanges} itens processados`, 3000);
            }
            return results;
        } catch (error) {
            console.error('[DataOptimizationManager] Erro na limpeza:', error);
            return results;
        }
    },

    cleanupOldHistory() {
        let removedCount = 0;
        TaskState.tasks.forEach(task => {
            if (task.completionHistory && task.completionHistory.length > this.MAX_HISTORY_ENTRIES) {
                const originalLength = task.completionHistory.length;
                task.completionHistory = task.completionHistory.slice(-this.MAX_HISTORY_ENTRIES);
                removedCount += (originalLength - task.completionHistory.length);
            }
        });
        return removedCount;
    },

    removeDuplicateTasks() {
        let removedCount = 0;
        const seenIds = new Set();
        TaskState.tasks = TaskState.tasks.filter(task => {
            if (!task || task.id === undefined || task.id === null) return false;
            if (seenIds.has(task.id)) { removedCount++; return false; }
            seenIds.add(task.id);
            return true;
        });
        return removedCount;
    },

    optimizeLargeTasks() {
        let optimizedCount = 0;
        TaskState.tasks.forEach(task => {
            let wasOptimized = false;
            if (task.subtasks && task.subtasks.length > this.MAX_SUBTASKS_PER_TASK) {
                task.subtasks = task.subtasks.slice(0, this.MAX_SUBTASKS_PER_TASK);
                wasOptimized = true;
            }
            if (task.description && task.description.length > 1000) {
                task.description = task.description.substring(0, 1000) + '...';
                wasOptimized = true;
            }
            if (wasOptimized) optimizedCount++;
        });
        return optimizedCount;
    },

    calculateStorageSize() {
        try {
            const data = JSON.stringify({ tasks: TaskState.tasks, profiles: TaskState.profiles, settings: AppSettings });
            return new Blob([data]).size;
        } catch { return 0; }
    },

    validateNewTask(taskData) {
        const warnings = [];
        const columnTasks = TaskDataManager.getTasksByColumnType(taskData.columnType);
        if (columnTasks.length >= this.MAX_TASKS_PER_COLUMN) {
            warnings.push(`A coluna "${taskData.columnType}" atingiu o limite de ${this.MAX_TASKS_PER_COLUMN} tarefas`);
        }
        const currentSize = this.calculateStorageSize();
        if (currentSize > this.MAX_STORAGE_SIZE * 0.8) {
            warnings.push('Sistema está ficando sem espaço. Considere arquivar tarefas antigas.');
        }
        return { isValid: warnings.length === 0, warnings };
    },

    generateOptimizationReport() {
        const health = this.checkSystemHealth();
        const storageSize = this.calculateStorageSize();
        return {
            timestamp: new Date().toISOString(),
            totalTasks: TaskState.tasks.length,
            storageSize: { bytes: storageSize, megabytes: (storageSize / 1024 / 1024).toFixed(2) },
            storageLimit: { bytes: this.MAX_STORAGE_SIZE, megabytes: (this.MAX_STORAGE_SIZE / 1024 / 1024).toFixed(2) },
            health,
            recommendations: this.generateRecommendations(health)
        };
    },

    generateRecommendations(health) {
        const recommendations = [];
        if (health.needsCleanup) recommendations.push('Execute uma limpeza manual para otimizar o desempenho');
        for (const [columnType, data] of Object.entries(health.columns)) {
            if (data.isOverLimit) recommendations.push(`Considere dividir a coluna "${columnType}" (${data.count} tarefas)`);
        }
        const storageSize = this.calculateStorageSize();
        if (storageSize > this.MAX_STORAGE_SIZE * 0.7) recommendations.push('Arquive tarefas antigas para liberar espaço');
        return recommendations;
    }
};

// ===== BACKUP MANAGER =====
const BackupManager = {
    lastBackup: null,
    interval: 5 * 60 * 1000,
    autoBackupEnabled: true,

    init() {
        if (this.autoBackupEnabled) {
            setInterval(() => this.createAutoBackup(), this.interval);
        }
        window.addEventListener('beforeunload', () => this.createAutoBackup());
        console.log('[BackupManager] Inicializado');
    },

    createAutoBackup() {
        try {
            const backupData = this.generateBackupData();
            localStorage.setItem('checklist-backup', JSON.stringify(backupData));
            this.lastBackup = new Date();
            console.log('[BackupManager] Backup automático criado');
        } catch (error) {
            console.warn('[BackupManager] Falha ao criar backup automático:', error);
        }
    },

    generateBackupData() {
        let stickyNotes = [];
        try {
            const notesData = localStorage.getItem('sticky-notes');
            if (notesData) stickyNotes = JSON.parse(notesData);
        } catch (error) { console.warn('[BackupManager] Erro ao carregar notas:', error); }
        return {
            version: '2.0',
            timestamp: new Date().toISOString(),
            profiles: TaskState.profiles,
            currentProfile: TaskState.currentProfile,
            settings: AppSettings,
            columnOrder: TaskState.columnTypeOrder,
            stickyNotes: stickyNotes,
            uiState: {
                collapsedColumns: UIState.collapsedColumnsByType,
                compactViewColumns: UIState.isCompactViewByColumn,
                columnWidths: UIState.columnWidths
            },
            metadata: {
                totalTasks: TaskState.tasks.length,
                totalProfiles: Object.keys(TaskState.profiles).length,
                totalNotes: stickyNotes.length,
                backupSource: 'manual'
            }
        };
    },

    exportToFile() {
        try {
            const backupData = this.generateBackupData();
            backupData.metadata.backupSource = 'manual-export';
            const now = new Date();
            const dateStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
            const timeStr = `${String(now.getHours()).padStart(2, '0')}${String(now.getMinutes()).padStart(2, '0')}`;
            const filename = `checklist-backup-${dateStr}-${timeStr}.json`;
            const dataStr = JSON.stringify(backupData, null, 2);
            const blob = new Blob([dataStr], { type: 'application/json' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = filename;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            URL.revokeObjectURL(url);
            NotificationSystem.show('✅ Backup exportado com sucesso!', 3000);
            localStorage.setItem('lastManualBackup', Date.now().toString());
            return true;
        } catch (error) {
            console.error('[BackupManager] Erro ao exportar:', error);
            NotificationSystem.show('❌ Erro ao exportar backup', 3000);
            return false;
        }
    },

    async importFromFile() {
        return new Promise((resolve) => {
            const input = document.createElement('input');
            input.type = 'file';
            input.accept = '.json';
            input.onchange = async (e) => {
                const file = e.target.files[0];
                if (!file) { resolve(false); return; }
                try {
                    const text = await file.text();
                    const backupData = JSON.parse(text);
                    if (!this.validateBackupData(backupData)) {
                        await ModalManager.alert('Erro', 'Arquivo de backup inválido ou corrompido.');
                        resolve(false); return;
                    }
                    const confirmed = await ModalManager.confirm(
                        'Restaurar Backup',
                        `Deseja restaurar o backup de ${new Date(backupData.timestamp).toLocaleString('pt-BR')}?\n\n` +
                        `📊 ${backupData.metadata?.totalTasks || 0} tarefa(s)\n` +
                        `👤 ${backupData.metadata?.totalProfiles || 0} perfil(is)\n` +
                        `📝 ${backupData.metadata?.totalNotes || 0} nota(s) adesiva(s)\n\n` +
                        `⚠️ ATENÇÃO: Seus dados atuais serão substituídos!`
                    );
                    if (!confirmed) { resolve(false); return; }
                    this.restoreBackupData(backupData);
                    NotificationSystem.show('✅ Backup restaurado com sucesso!', 3000);
                    setTimeout(() => window.location.reload(), 1000);
                    resolve(true);
                } catch (error) {
                    console.error('[BackupManager] Erro ao importar:', error);
                    await ModalManager.alert('Erro', 'Não foi possível ler o arquivo de backup.');
                    resolve(false);
                }
            };
            input.click();
        });
    },

    validateBackupData(data) {
        if (!data || typeof data !== 'object') return false;
        if (!data.version) return false;
        if (!data.timestamp) return false;
        if (!data.profiles || typeof data.profiles !== 'object') return false;
        if (Object.keys(data.profiles).length === 0) return false;
        if (data.stickyNotes && !Array.isArray(data.stickyNotes)) {
            console.warn('[BackupManager] Notas adesivas em formato inválido');
        }
        console.log('[BackupManager] Backup validado:', data.version);
        return true;
    },

    restoreBackupData(backupData) {
        try {
            TaskState.profiles = backupData.profiles;
            TaskState.currentProfile = backupData.currentProfile || Object.keys(backupData.profiles)[0];
            TaskState.tasks = TaskState.profiles[TaskState.currentProfile] || [];
            if (backupData.settings) Object.assign(AppSettings, backupData.settings);
            if (backupData.columnOrder) TaskState.columnTypeOrder = backupData.columnOrder;
            if (backupData.uiState) {
                if (backupData.uiState.collapsedColumns) UIState.collapsedColumnsByType = backupData.uiState.collapsedColumns;
                if (backupData.uiState.compactViewColumns) UIState.isCompactViewByColumn = backupData.uiState.compactViewColumns;
                if (backupData.uiState.columnWidths) UIState.columnWidths = StorageManager._sanitizeColumnWidths(backupData.uiState.columnWidths);
            }
            if (backupData.stickyNotes && Array.isArray(backupData.stickyNotes)) {
                localStorage.setItem('sticky-notes', JSON.stringify(backupData.stickyNotes));
                StickyNotesManager.notes = backupData.stickyNotes;
                console.log(`[BackupManager] ${backupData.stickyNotes.length} nota(s) restaurada(s)`);
            }
            StorageManager.save();
            console.log('[BackupManager] Dados restaurados com sucesso');
            console.log(`[BackupManager] ${TaskState.tasks.length} tarefas carregadas`);
            return true;
        } catch (error) {
            console.error('[BackupManager] Erro ao restaurar dados:', error);
            return false;
        }
    },

    async restoreAutoBackup() {
        try {
            const backupStr = localStorage.getItem('checklist-backup');
            if (!backupStr) {
                await ModalManager.alert('Aviso', 'Nenhum backup automático encontrado.');
                return false;
            }
            const backupData = JSON.parse(backupStr);
            if (!this.validateBackupData(backupData)) {
                await ModalManager.alert('Erro', 'Backup automático corrompido.');
                return false;
            }
            const confirmed = await ModalManager.confirm(
                'Restaurar Backup Automático',
                `Deseja restaurar o backup automático de ${new Date(backupData.timestamp).toLocaleString('pt-BR')}?`
            );
            if (!confirmed) return false;
            this.restoreBackupData(backupData);
            NotificationSystem.show('✅ Backup automático restaurado!', 3000);
            setTimeout(() => window.location.reload(), 1000);
            return true;
        } catch (error) {
            console.error('[BackupManager] Erro ao restaurar backup automático:', error);
            await ModalManager.alert('Erro', 'Não foi possível restaurar o backup automático.');
            return false;
        }
    },

    getLastBackupInfo() {
        try {
            const backupStr = localStorage.getItem('checklist-backup');
            if (!backupStr) return null;
            const backupData = JSON.parse(backupStr);
            return {
                timestamp: backupData.timestamp,
                date: new Date(backupData.timestamp),
                totalTasks: backupData.metadata?.totalTasks || 0,
                totalProfiles: backupData.metadata?.totalProfiles || 0
            };
        } catch { return null; }
    }
};

// ===== BACKUP REMINDER =====
const BackupReminder = {
    REMINDER_INTERVAL: 7 * 24 * 60 * 60 * 1000,

    init() {
        this.checkIfShouldRemind();
    },

    checkIfShouldRemind() {
        const lastReminder = localStorage.getItem('lastBackupReminder');
        const lastBackup = localStorage.getItem('lastManualBackup');
        const now = Date.now();
        if (!lastBackup || (now - parseInt(lastBackup)) > this.REMINDER_INTERVAL) {
            if (!lastReminder || (now - parseInt(lastReminder)) > (3 * 24 * 60 * 60 * 1000)) {
                this.showReminder();
            }
        }
    },

    async showReminder() {
        localStorage.setItem('lastBackupReminder', Date.now().toString());
        const shouldBackup = await ModalManager.confirm(
            '💾 Lembrete de Backup',
            'Você não faz backup há mais de 7 dias!\n\n⚠️ Se limpar o cache do navegador, todos os dados serão perdidos.\n\n✅ Deseja fazer backup agora?'
        );
        if (shouldBackup) {
            const success = BackupManager.exportToFile();
            if (success) localStorage.setItem('lastManualBackup', Date.now().toString());
        }
    }
};

window.DataOptimizationManager = DataOptimizationManager;
window.BackupManager = BackupManager;
window.BackupReminder = BackupReminder;