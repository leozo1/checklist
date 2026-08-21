// js/main.js
// ===== INICIALIZAÇÃO DO SISTEMA =====
document.addEventListener('DOMContentLoaded', function() {
    try {
        // Inicializar EventBus
        EventBus.init();

        // Carregar dados
        StorageManager.load();

        // Verificar mudança de dia
        const lastCheck = localStorage.getItem('lastDayCheck') || '';
        const todayCheck = Utils.getTodayAsString();
        if (lastCheck !== todayCheck) {
            console.log('🌅 Novo dia detectado! Forçando manutenção completa...');
            localStorage.removeItem('lastRecurrenceMaintenance');
        }
        localStorage.setItem('lastDayCheck', todayCheck);

        // Carregar tarefas do perfil atual
        TaskDataManager.loadTasksForCurrentProfile();

        // Executar manutenção de recorrência
        console.log('🔄 Executando manutenção automática na inicialização...');
        RecurrenceManager.performDailySystemMaintenance();

        // Inicializar todos os sistemas
        ShortcutSystem.init();
        StickyNotesManager.init();
        DescriptionHoverManager.init();
        BackupManager.init();
        BackupReminder.init();
        DataOptimizationManager.init();

        // Tratamento de erros
        ErrorHandler.init();

        // Renderizar interface
        Renderer.renderCompleteInterface();

        console.log('✅ Sistema Checklist 2.0 inicializado com sucesso');

        // Verificar mudança de dia a cada 60 segundos
        setInterval(() => {
            const lastCheck = localStorage.getItem('lastDayCheck') || '';
            const todayCheck = Utils.getTodayAsString();
            if (lastCheck !== todayCheck) {
                console.log('[Sistema] 🌅 Novo dia detectado!');
                localStorage.setItem('lastDayCheck', todayCheck);
                if (!document.hidden) {
                    RecurrenceManager.performDailySystemMaintenance();
                    EventBus.emit('render:required');
                    NotificationSystem.show('🌅 Novo dia! Tarefas atualizadas', 3000);
                }
            }
        }, 60000);

        // Backup automático ao sair
        window.addEventListener('beforeunload', () => {
            console.log('[Sistema] Limpando recursos...');
            DebounceManager.cancelAll();
            Object.keys(InteractionState.pendingMoveTimeoutsByTask).forEach(taskId => {
                clearTimeout(InteractionState.pendingMoveTimeoutsByTask[taskId]);
            });
            InteractionState.pendingMoveTimeoutsByTask = {};
            StorageManager.saveImmediate();
            BackupManager.createAutoBackup();
        });

        // Recuperar dados corrompidos
        const currentData = localStorage.getItem('profiles');
        if (!currentData || currentData === '{}') {
            const backup = localStorage.getItem('checklist-backup');
            if (backup) {
                if (confirm('Dados corrompidos. Restaurar backup?')) {
                    const backupData = JSON.parse(backup);
                    BackupManager.restoreBackupData(backupData);
                }
            }
        }

    } catch (error) {
        console.error('❌ Erro na inicialização do sistema:', error);
        NotificationSystem.show('❌ Erro ao inicializar o sistema', 5000);
    }
});

// ===== ERROR HANDLER =====
const ErrorHandler = {
    init() {
        window.addEventListener('error', this.handleError);
        window.addEventListener('unhandledrejection', this.handlePromiseRejection);
    },

    handleError(event) {
        console.error('Erro global:', event.error);
        NotificationSystem.show('❌ Ocorreu um erro inesperado', 5000);
        setTimeout(() => {
            if (!document.querySelector('.column')) {
                console.log('Tentando recuperação automática...');
                EventBus.emit('render:required');
            }
        }, 1000);
    },

    handlePromiseRejection(event) {
        console.error('Promise rejeitada:', event.reason);
        event.preventDefault();
    }
};

// ===== DEBOUNCE MANAGER (para evitar renderizações excessivas) =====
const DebounceManager = {
    timers: {},
    execute(id, callback, delay = 100) {
        if (this.timers[id]) clearTimeout(this.timers[id]);
        this.timers[id] = setTimeout(() => {
            callback();
            delete this.timers[id];
        }, delay);
    },
    cancel(id) {
        if (this.timers[id]) {
            clearTimeout(this.timers[id]);
            delete this.timers[id];
        }
    },
    cancelAll() {
        Object.keys(this.timers).forEach(id => {
            clearTimeout(this.timers[id]);
        });
        this.timers = {};
    },
    scheduleRender(type = 'full', delay = 100) {
        this.execute('scheduled-render', () => {
            switch(type) {
                case 'topbar': Renderer.updateTopBar(); break;
                default: EventBus.emit('render:required');
            }
        }, delay);
    }
};

// ===== LISTENERS GLOBAIS =====
EventBus.on('render:required', () => {
    Renderer.renderCompleteInterface();
});

EventBus.on('task:visual-update-required', ({ taskId }) => {
    // Re-render da tarefa específica
    Renderer.renderCompleteInterface(); // fallback: render completo
});

EventBus.on('settings:changed', () => {
    EventBus.emit('render:required');
});

EventBus.on('tag:filter-changed', () => {
    EventBus.emit('render:required');
});

// Exportar globais
window.ErrorHandler = ErrorHandler;
window.DebounceManager = DebounceManager;