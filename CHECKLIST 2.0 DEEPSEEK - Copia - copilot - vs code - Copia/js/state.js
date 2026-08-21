// js/state.js

// ===== CONSTANTES E CONFIGURAÇÕES =====
const RECURRENCE_OPTIONS = [
    { value: 'none', label: 'Sem recorrência' },
    { value: 'daily', label: 'Diário' },
    { value: 'weekly', label: 'Semanal' },
    { value: 'biweekly', label: 'Quinzenal' },
    { value: 'monthly', label: 'Mensal' }
];

const CARD_COLORS = [
    { value: '#fecaca', label: 'Vermelho Suave' },
    { value: '#fed7aa', label: 'Laranja Suave' },
    { value: '#fef08a', label: 'Amarelo Suave' },
    { value: '#bbf7d0', label: 'Verde Suave' },
    { value: '#bfdbfe', label: 'Azul Suave' },
    { value: '#ddd6fe', label: 'Anil Suave' },
    { value: '#e9d5ff', label: 'Violeta Suave' },
    { value: '#f8fafc', label: 'Branco Pérola' },
    { value: '#e2e8f0', label: 'Cinza Claro' },
    { value: '#fbcfe8', label: 'Rosa Suave' }
];

const DAYS_MAP = { daily: 1, weekly: 7, biweekly: 14, monthly: 30 };
const QUICK_UNDO_WINDOW = 3000;

// ===== ESTRUTURA DE ESTADO =====

// Estado das Tarefas e Perfis
const TaskState = {
    currentProfile: 'Principal',
    profiles: {},
    tasks: [],
    columnTypeOrder: []
};

// Estado Visual (Interface)
const UIState = {
    collapsedColumnsByType: {},
    isCompactViewByColumn: {},
    columnWidths: {},
    scrollPosition: { modal: 0, viewport: 0 },
    openMenuInstances: {
        taskMenu: { id: null, coords: { top: 0, left: 0 } },
        subtaskMenu: { taskId: null, subId: null, coords: { top: 0, left: 0 } },
        columnMenu: { columnType: null, coords: { top: 0, left: 0 } }
    },
    isShowingShortcutsHelp: false,
    pomodoroTaskId: null,
    hasActiveModalInput: false,
    showCalendar: false,
    calendarMonthOffset: 0
};

// Estado de Interações temporárias
const InteractionState = {
    quickUndoTimestamps: {
        tasks: {},
        subtasks: {}
    },
    pendingMoveTimeoutsByTask: {},
    dragState: {
        task: { draggedTaskId: null, overTaskId: null, position: null, lastUpdate: 0 },
        column: { draggedColumnType: null, overColumnType: null, position: null },
        subtask: { draggedTaskId: null, draggedSubtaskId: null, overSubtaskId: null, position: null }
    },
    modalState: {
        subtasks: [],
        selectedCardColor: '#313a45',
        selectedRecurrenceType: 'none',
        taskId: null,
        selectedTags: []
    }
};

// Configurações do Usuário
const AppSettings = {
    shouldShowTagManager: true,
    shouldShowAlerts: true,
    shouldShowTagFilters: true,
    availableTags: ['Urgente', 'Trabalho', 'Pessoal', 'Estudo'],
    shouldShowRecurrenceStats: false,
    tagFilterMode: 'OR',
    pomodoroMinutes: 25
};

// Estado dos Filtros
const FilterState = {
    activeTagFilters: [],
    pageTitle: 'Checklist',
    searchQuery: '',
    dateFilter: null
};

// Exportar para o escopo global
window.TaskState = TaskState;
window.UIState = UIState;
window.InteractionState = InteractionState;
window.AppSettings = AppSettings;
window.FilterState = FilterState;
window.RECURRENCE_OPTIONS = RECURRENCE_OPTIONS;
window.CARD_COLORS = CARD_COLORS;
window.DAYS_MAP = DAYS_MAP;
window.QUICK_UNDO_WINDOW = QUICK_UNDO_WINDOW;