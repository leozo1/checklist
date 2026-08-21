// js/menu.js
// ===== MENU SYSTEM =====
const MenuSystem = {
    toggleTaskMenu(event, id) {
        event.stopPropagation();
        UIState.openMenuInstances.subtaskMenu = { taskId: null, subId: null, coords: { top: 0, left: 0 } };
        UIState.openMenuInstances.columnMenu = { columnType: null, coords: { top: 0, left: 0 } };
        if (UIState.openMenuInstances.taskMenu.id === id) {
            UIState.openMenuInstances.taskMenu.id = null;
            this.renderAllMenus();
            return;
        }
        const rect = event.currentTarget.getBoundingClientRect();
        let left = rect.left;
        let top = rect.bottom;
        const menuWidth = 180, menuHeight = 140;
        if (left + menuWidth > window.innerWidth) left = rect.right - menuWidth;
        if (top + menuHeight > window.innerHeight) top = rect.top - menuHeight;
        UIState.openMenuInstances.taskMenu.coords = { top, left };
        UIState.openMenuInstances.taskMenu.id = id;
        this.renderAllMenus();
    },

    closeTaskMenu() {
        UIState.openMenuInstances.taskMenu.id = null;
        this.renderAllMenus();
    },

    toggleSubtaskMenu(event, taskId, subtaskId) {
        event.stopPropagation();
        UIState.openMenuInstances.taskMenu.id = null;
        UIState.openMenuInstances.columnMenu = { columnType: null, coords: { top: 0, left: 0 } };
        if (UIState.openMenuInstances.subtaskMenu.taskId === taskId && UIState.openMenuInstances.subtaskMenu.subId === subtaskId) {
            UIState.openMenuInstances.subtaskMenu = { taskId: null, subId: null, coords: { top: 0, left: 0 } };
            this.renderAllMenus();
            return;
        }
        const rect = event.currentTarget.getBoundingClientRect();
        let left = rect.left;
        let top = rect.bottom;
        const menuWidth = 180, menuHeight = 140;
        if (left + menuWidth > window.innerWidth) left = rect.right - menuWidth;
        if (top + menuHeight > window.innerHeight) top = rect.top - menuHeight;
        UIState.openMenuInstances.subtaskMenu = { taskId, subId: subtaskId, coords: { top, left } };
        this.renderAllMenus();
    },

    closeSubtaskMenu() {
        UIState.openMenuInstances.subtaskMenu = { taskId: null, subId: null, coords: { top: 0, left: 0 } };
        this.renderAllMenus();
    },

    toggleColumnMenu(event, columnType) {
        event.stopPropagation();
        UIState.openMenuInstances.taskMenu.id = null;
        UIState.openMenuInstances.subtaskMenu = { taskId: null, subId: null, coords: { top: 0, left: 0 } };
        if (UIState.openMenuInstances.columnMenu.columnType === columnType) {
            UIState.openMenuInstances.columnMenu.columnType = null;
            this.renderAllMenus();
            return;
        }
        const rect = event.currentTarget.getBoundingClientRect();
        let left = rect.left;
        let top = rect.bottom;
        const menuWidth = 180, menuHeight = 180;
        if (left + menuWidth > window.innerWidth) left = rect.right - menuWidth;
        if (top + menuHeight > window.innerHeight) top = rect.top - menuHeight;
        UIState.openMenuInstances.columnMenu.coords = { top, left };
        UIState.openMenuInstances.columnMenu.columnType = columnType;
        this.renderAllMenus();
    },

    closeColumnMenu() {
        UIState.openMenuInstances.columnMenu.columnType = null;
        this.renderAllMenus();
    },

    displayTaskEditModal(id) {
        const task = TaskState.tasks.find(task => task.id === id);
        if (task) ModalSystem.displayTaskModal(task);
    },

    renderAllMenus() {
        let html = '';
        if (UIState.openMenuInstances.taskMenu.id !== null) {
            const { top, left } = UIState.openMenuInstances.taskMenu.coords;
            html += '<div class="task-menu" style="top:' + top + 'px; left:' + left + 'px;" onclick="event.stopPropagation()">';
            html += '<div class="task-menu-header"><span></span><button onclick="MenuSystem.closeTaskMenu()" title="Fechar">✕</button></div>';
            const pomodoroLabel = PomodoroSystem.isRunning(UIState.openMenuInstances.taskMenu.id) ? '⏹️ Parar temporizador' : '🍅 Temporizador';
            html += '<button onclick="MenuSystem.closeTaskMenu(); PomodoroSystem.startOrStop(' + UIState.openMenuInstances.taskMenu.id + ')">' + pomodoroLabel + '</button>';
            html += '<button onclick="MenuSystem.closeTaskMenu(); MenuSystem.displayTaskEditModal(' + UIState.openMenuInstances.taskMenu.id + ')">✏️ Editar</button>';
            html += '<button onclick="MenuSystem.closeTaskMenu(); TaskBusinessLogic.duplicateTask(' + UIState.openMenuInstances.taskMenu.id + ')">📋 Duplicar</button>';
            html += '<button onclick="MenuSystem.closeTaskMenu(); TaskBusinessLogic.deleteTaskWithConfirmation(' + UIState.openMenuInstances.taskMenu.id + ')" class="text-red-400">🗑️ Excluir</button>';
            html += '</div>';
        }
        if (UIState.openMenuInstances.subtaskMenu.taskId !== null) {
            const { top, left } = UIState.openMenuInstances.subtaskMenu.coords;
            const task = TaskState.tasks.find(task => task.id === UIState.openMenuInstances.subtaskMenu.taskId);
            const subtask = task ? task.subtasks.find(subtask => subtask.id === UIState.openMenuInstances.subtaskMenu.subId) : null;
            html += '<div class="subtask-menu" style="top:' + top + 'px; left:' + left + 'px;" onclick="event.stopPropagation()">';
            html += '<div class="subtask-menu-header"><span></span><button onclick="MenuSystem.closeSubtaskMenu()" title="Fechar">✕</button></div>';
            if (subtask && subtask.isLink) {
                html += '<button onclick="MenuSystem.closeSubtaskMenu(); SubtaskManager.updateSubtaskUrl(' + UIState.openMenuInstances.subtaskMenu.taskId + ',' + UIState.openMenuInstances.subtaskMenu.subId + ')">🔗 Editar URL</button>';
            }
            html += '<button onclick="MenuSystem.closeSubtaskMenu(); SubtaskManager.toggleSubtaskAsLink(' + UIState.openMenuInstances.subtaskMenu.taskId + ',' + UIState.openMenuInstances.subtaskMenu.subId + ')">' + (subtask && subtask.isLink ? '❌ Remover Link' : '🔗 Link') + '</button>';
            html += '<button onclick="MenuSystem.closeSubtaskMenu(); SubtaskManager.updateSubtaskText(' + UIState.openMenuInstances.subtaskMenu.taskId + ',' + UIState.openMenuInstances.subtaskMenu.subId + ')">✏️ Editar subitem</button>';
            html += '<button onclick="MenuSystem.closeSubtaskMenu(); SubtaskManager.deleteSubtask(' + UIState.openMenuInstances.subtaskMenu.taskId + ',' + UIState.openMenuInstances.subtaskMenu.subId + ')" class="text-red-400">🗑️ Excluir</button>';
            html += '</div>';
        }
        if (UIState.openMenuInstances.columnMenu.columnType !== null) {
            const { top, left } = UIState.openMenuInstances.columnMenu.coords;
            html += '<div class="type-menu" style="top:' + top + 'px; left:' + left + 'px;" onclick="event.stopPropagation()">';
            html += '<div class="type-menu-header"><span></span><button onclick="MenuSystem.closeColumnMenu()" title="Fechar">✕</button></div>';
            html += '<button onclick="MenuSystem.closeColumnMenu(); Renderer.updateColumnTypeName(\'' + Utils.escapeTextForSingleQuote(UIState.openMenuInstances.columnMenu.columnType) + '\')">✏️ Editar</button>';
            html += '<button onclick="MenuSystem.closeColumnMenu(); Renderer.resetColumnWidth(\'' + Utils.escapeTextForSingleQuote(UIState.openMenuInstances.columnMenu.columnType) + '\')">↺ Largura padrão</button>';
            html += '<button onclick="MenuSystem.closeColumnMenu(); Renderer.deleteColumnType(\'' + Utils.escapeTextForSingleQuote(UIState.openMenuInstances.columnMenu.columnType) + '\')" class="text-red-400">🗑️ Excluir</button>';
            html += '</div>';
        }
        const container = document.getElementById('floating-menus-container');
        if (container) container.innerHTML = html;
    }
};

window.MenuSystem = MenuSystem;