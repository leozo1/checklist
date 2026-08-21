// js/description.js
// ===== DESCRIPTION HOVER MANAGER =====
const DescriptionHoverManager = {
    currentPopover: null,
    hoverTimeout: null,
    currentTaskId: null,
    isEditMode: false,

    init() {
        document.addEventListener('click', (e) => {
            if (this.currentPopover &&
                !e.target.closest('.task-description-popover') &&
                !e.target.closest('.task-description-hover-area')) {
                this.closePopover();
            }
        });
        EventBus.on('task:deleted', ({ taskId }) => {
            if (this.currentTaskId === taskId) {
                this.closePopover();
            }
        });
        console.log('[DescriptionHoverManager] Inicializado');
    },

    handleHoverStart(event, taskId) {
        if (this.hoverTimeout) clearTimeout(this.hoverTimeout);
        if (this.currentTaskId === taskId && this.currentPopover) return;
        if (this.currentPopover && this.currentTaskId !== taskId) this.closePopover();
        this.hoverTimeout = setTimeout(() => this.showPopover(event, taskId), 1000);
    },

    handleHoverEnd(event, taskId) {
        if (this.hoverTimeout) {
            clearTimeout(this.hoverTimeout);
            this.hoverTimeout = null;
        }
        if (this.currentPopover && !this.isEditMode) {
            setTimeout(() => {
                const popover = document.querySelector('.task-description-popover');
                if (popover && !popover.matches(':hover')) this.closePopover();
            }, 200);
        }
    },

    showPopover(event, taskId) {
        const task = TaskDataManager.getTaskById(taskId);
        if (!task) return;
        if (!task.description || !task.description.trim()) return;
        this.currentTaskId = taskId;
        this.isEditMode = false;
        const popover = document.createElement('div');
        popover.className = 'task-description-popover';
        popover.innerHTML = this._buildPopoverHTML(task);
        document.body.appendChild(popover);
        this.currentPopover = popover;
        this._positionPopover(popover, event);
        this._attachPopoverListeners(popover, taskId);
    },

    _buildPopoverHTML(task) {
        return `
            <div class="task-description-popover-header">
                <div class="task-description-popover-title">📝 Descrição</div>
                <div class="task-description-popover-actions">
                    <button class="task-description-popover-btn" data-action="edit" title="Editar">✏️</button>
                    <button class="task-description-popover-btn" data-action="copy" title="Copiar">📋</button>
                    <button class="task-description-popover-btn" data-action="close" title="Fechar">✕</button>
                </div>
            </div>
            <div class="task-description-popover-content" contenteditable="false">${Utils.convertLineBreaksToHTML(Utils.sanitizeHtmlForDisplay(task.description))}</div>
        `;
    },

    _positionPopover(popover, event) {
        const rect = event.target.closest('.task-card').getBoundingClientRect();
        let top = rect.top - 10;
        let left = rect.left + rect.width + 10;
        const popoverRect = popover.getBoundingClientRect();
        if (left + popoverRect.width > window.innerWidth) left = rect.left - popoverRect.width - 10;
        if (top + popoverRect.height > window.innerHeight) top = window.innerHeight - popoverRect.height - 20;
        if (top < 10) top = 10;
        popover.style.top = top + 'px';
        popover.style.left = left + 'px';
    },

    _attachPopoverListeners(popover, taskId) {
        const editBtn = popover.querySelector('[data-action="edit"]');
        if (editBtn) editBtn.addEventListener('click', () => this.toggleEditMode(taskId));
        const copyBtn = popover.querySelector('[data-action="copy"]');
        if (copyBtn) copyBtn.addEventListener('click', () => this.copyDescription(taskId));
        const closeBtn = popover.querySelector('[data-action="close"]');
        if (closeBtn) closeBtn.addEventListener('click', () => this.closePopover());
        popover.addEventListener('mouseenter', () => { if (this.hoverTimeout) clearTimeout(this.hoverTimeout); });
        popover.addEventListener('mouseleave', () => {
            if (!this.isEditMode) setTimeout(() => this.closePopover(), 300);
        });
    },

    toggleEditMode(taskId) {
        if (!this.currentPopover) return;
        const content = this.currentPopover.querySelector('.task-description-popover-content');
        const editBtn = this.currentPopover.querySelector('[data-action="edit"]');
        if (!this.isEditMode) {
            this.isEditMode = true;
            content.contentEditable = 'true';
            content.focus();
            editBtn.textContent = '💾';
            editBtn.title = 'Salvar';
            const footer = document.createElement('div');
            footer.className = 'task-description-popover-footer';
            footer.innerHTML = `<button class="cosmic-btn-small" data-action="cancel">Cancelar</button><button class="cosmic-btn-small" data-action="save">Salvar</button>`;
            this.currentPopover.appendChild(footer);
            footer.querySelector('[data-action="cancel"]').addEventListener('click', () => this.cancelEdit(taskId));
            footer.querySelector('[data-action="save"]').addEventListener('click', () => this.saveDescription(taskId));
        } else {
            this.saveDescription(taskId);
        }
    },

    saveDescription(taskId) {
        if (!this.currentPopover) return;
        const content = this.currentPopover.querySelector('.task-description-popover-content');
        const newDescription = content.innerHTML
            .replace(/<br\s*\/?>/gi, '\n')
            .replace(/<div>/gi, '\n')
            .replace(/<\/div>/gi, '')
            .replace(/<[^>]*>/g, '')
            .trim();
        TaskDataManager.updateTask(taskId, { description: newDescription });
        NotificationSystem.show('✅ Descrição atualizada', 2000);
        this.closePopover();
    },

    cancelEdit(taskId) {
        const task = TaskDataManager.getTaskById(taskId);
        if (!task) return;
        const content = this.currentPopover.querySelector('.task-description-popover-content');
        content.textContent = task.description;
        content.contentEditable = 'false';
        const footer = this.currentPopover.querySelector('.task-description-popover-footer');
        if (footer) footer.remove();
        const editBtn = this.currentPopover.querySelector('[data-action="edit"]');
        editBtn.textContent = '✏️';
        editBtn.title = 'Editar';
        this.isEditMode = false;
    },

    copyDescription(taskId) {
        const task = TaskDataManager.getTaskById(taskId);
        if (!task || !task.description) return;
        navigator.clipboard.writeText(task.description)
            .then(() => NotificationSystem.show('📋 Descrição copiada', 2000))
            .catch(err => NotificationSystem.show('❌ Erro ao copiar', 2000));
    },

    closePopover() {
        if (this.currentPopover) {
            this.currentPopover.remove();
            this.currentPopover = null;
            this.currentTaskId = null;
            this.isEditMode = false;
        }
        if (this.hoverTimeout) {
            clearTimeout(this.hoverTimeout);
            this.hoverTimeout = null;
        }
    }
};

window.DescriptionHoverManager = DescriptionHoverManager;