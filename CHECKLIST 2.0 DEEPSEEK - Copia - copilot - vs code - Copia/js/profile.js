// js/profile.js
// ===== PROFILE MANAGER =====
const ProfileManager = {
    showMenu() {
        const profileList = Object.keys(TaskState.profiles);
        let content = '<div class="space-y-2 mb-4 max-h-64 overflow-y-auto scroll-dark">';
        profileList.forEach(profile => {
            const safe = Utils.escapeTextForSingleQuote(profile);
            const count = (TaskState.profiles[profile] || []).length;
            content += `<div class="flex items-center gap-2 bg-slate-700/50 p-3 rounded-lg ${profile === TaskState.currentProfile ? 'border-2 border-blue-500' : ''}">`;
            content += `<button onclick="ProfileManager.switchProfile('${safe}'); ModalManager.closeModal()" class="flex-1 text-left min-w-0">`;
            content += `<div class="font-medium truncated-text" title="${Utils.sanitizeHtmlForDisplay(profile)}">${Utils.sanitizeHtmlForDisplay(Utils.truncateTextWithEllipsis(profile, 25))}</div>`;
            content += `<div class="text-slate-400 text-xs">${count} tarefa${count !== 1 ? 's' : ''}</div></button>`;
            content += `<button onclick="ProfileManager.renameProfile('${safe}')" class="cosmic-btn-small" title="Renomear">✏️</button>`;
            content += `<button onclick="ProfileManager.deleteProfile('${safe}')" class="cosmic-btn-small" title="Excluir">🗑️</button>`;
            content += '</div>';
        });
        content += '</div>';
        content += '<button onclick="ProfileManager.createProfile()" class="cosmic-btn w-full">+ Criar Novo Perfil</button>';
        ModalManager.createModal('Gerenciar Perfis', content, [
            { text: 'Cancelar', primary: false, action: () => null }
        ]);
    },

    async createProfile() {
        const name = await ModalManager.prompt('Novo Perfil', 'Nome do perfil', '');
        if (!name || !name.trim()) return;
        const trimmedName = name.trim();
        if (TaskState.profiles[trimmedName]) {
            await ModalManager.alert('Erro', 'Já existe um perfil com este nome!');
            return;
        }
        TaskState.profiles[trimmedName] = [];
        StorageManager.save();
        this.switchProfile(trimmedName);
        ModalManager.closeModal();
    },

    async renameProfile(oldName) {
        const newName = await ModalManager.prompt('Renomear Perfil', 'Nome do perfil', oldName);
        if (!newName || !newName.trim() || newName.trim() === oldName) return;
        const trimmedName = newName.trim();
        if (TaskState.profiles[trimmedName]) {
            await ModalManager.alert('Erro', 'Já existe um perfil com este nome!');
            return;
        }
        TaskState.profiles[trimmedName] = TaskState.profiles[oldName];
        delete TaskState.profiles[oldName];
        if (TaskState.currentProfile === oldName) {
            TaskState.currentProfile = trimmedName;
        }
        StorageManager.save();
        TaskDataManager.loadTasksForCurrentProfile();
        EventBus.emit('render:required');
        ModalManager.closeModal();
    },

    async deleteProfile(name) {
        const keys = Object.keys(TaskState.profiles);
        if (keys.length <= 1) {
            await ModalManager.alert('Aviso', 'Você precisa ter pelo menos um perfil!');
            return;
        }
        const confirmed = await ModalManager.confirm('Confirmar Exclusão', 'Deseja realmente excluir o perfil "' + name + '"? Todas as tarefas serão perdidas!');
        if (!confirmed) return;
        delete TaskState.profiles[name];
        if (TaskState.currentProfile === name) {
            TaskState.currentProfile = Object.keys(TaskState.profiles)[0];
        }
        TaskDataManager.loadTasksForCurrentProfile();
        StorageManager.save();
        EventBus.emit('render:required');
        ModalManager.closeModal();
    },

    switchProfile(name) {
        TaskState.profiles[TaskState.currentProfile] = TaskState.tasks;
        TaskState.currentProfile = name;
        TaskDataManager.loadTasksForCurrentProfile();
        EventBus.emit('render:required');
    }
};

window.ProfileManager = ProfileManager;