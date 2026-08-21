// js/modal.js
// ===== MODAL SYSTEM COMPLETO (criar/editar tarefa) =====
const ModalSystem = {
    displayTaskModal(taskData = null) {
        UIState.scrollPosition.modal = window.scrollY;
        const task = taskData;
        const isEdit = !!task;

        InteractionState.modalState.subtasks = isEdit && task.subtasks ? [...task.subtasks] : [];
        InteractionState.modalState.selectedCardColor = isEdit ? task.cardColor : '#313a45';
        InteractionState.modalState.selectedRecurrenceType = isEdit ? (task.recurrenceType || 'none') : 'none';
        InteractionState.modalState.taskId = isEdit ? task.id : null;
        InteractionState.modalState.selectedTags = isEdit && task.tags ? [...task.tags] : [];

        const currentAvailableTypes = [...new Set(TaskState.tasks.map(task => task.columnType))];

        const content = `
            <div class="space-y-3">
                <div>
                    <label class="block text-slate-300 mb-1 text-sm">Título</label>
                    <input id="taskTitle" value="${isEdit ? Utils.sanitizeHtmlForDisplay(task.title) : ''}" class="w-full bg-slate-700 text-white px-3 py-2 rounded-lg border border-slate-600 text-sm" placeholder="Digite o título...">
                </div>
                <div>
                    <label class="block text-slate-300 mb-1 text-sm">Descrição</label>
                    <textarea id="taskDescription" rows="3" class="w-full bg-slate-700 text-white px-3 py-2 rounded-lg border border-slate-600 text-sm resize-none" placeholder="Descrição da tarefa (opcional)">${isEdit && task.description ? Utils.convertHTMLToLineBreaks(task.description) : ''}</textarea>
                </div>
                <div>
                    <label class="block text-slate-300 mb-1 text-sm">Tipo da Coluna</label>
                    <input list="typesList" id="taskColumnType" value="${isEdit ? Utils.sanitizeHtmlForDisplay(task.columnType) : ''}" class="w-full bg-slate-700 text-white px-3 py-2 rounded-lg border border-slate-600 text-sm" placeholder="Digite ou selecione um tipo...">
                    <datalist id="typesList">${currentAvailableTypes.map(type => `<option value="${Utils.sanitizeHtmlForDisplay(type)}">`).join('')}</datalist>
                </div>
                ${AppSettings.shouldShowTagManager ? `
                <div>
                    <label class="block text-slate-300 mb-1 text-sm">Tags</label>
                    <div class="flex flex-wrap gap-1 mb-2" id="tagsContainer">
                        ${AppSettings.availableTags.map(tag => {
                            const isSelected = InteractionState.modalState.selectedTags.includes(tag);
                            return `<span class="tag ${isSelected ? 'selected' : ''}" onclick="ModalSystem.toggleTaskTagSelection('${Utils.escapeTextForSingleQuote(tag)}')">${Utils.sanitizeHtmlForDisplay(tag)}<span class="tag-remove" onclick="event.stopPropagation(); ModalSystem.deleteTagFromSystem('${Utils.escapeTextForSingleQuote(tag)}')">✕</span></span>`;
                        }).join('')}
                    </div>
                    <div class="flex gap-2">
                        <input type="text" id="newTagInput" class="flex-1 bg-slate-700 text-white px-3 py-2 rounded-lg border border-slate-600 text-sm" placeholder="Nova tag...">
                        <button onclick="ModalSystem.createNewTagFromInput()" class="cosmic-btn-small">+Tag</button>
                    </div>
                </div>
                ` : ''}
                <div>
                    <label class="block text-slate-300 mb-1 text-sm">Data de Vencimento (Opcional)</label>
                    <div class="flex gap-2 mb-2 flex-wrap">
                        <button type="button" onclick="ModalSystem.setTaskDueDate(0)" class="cosmic-btn-small">Hoje</button>
                        <button type="button" onclick="ModalSystem.setTaskDueDate(1)" class="cosmic-btn-small">Amanhã</button>
                        <button type="button" onclick="ModalSystem.setTaskDueDate(7)" class="cosmic-btn-small">+7 dias</button>
                        <button type="button" onclick="ModalSystem.setTaskDueDate(null)" class="cosmic-btn-small" style="background: rgba(239, 68, 68, 0.2); border-color: rgba(239, 68, 68, 0.5);">Limpar</button>
                    </div>
                    <input type="date" id="taskDueDate" value="${isEdit && task.dueDate ? task.dueDate : ''}" class="w-full bg-slate-700 text-white px-3 py-2 rounded-lg border border-slate-600 text-sm">
                </div>
                <div>
                    <label class="block text-slate-300 mb-1 text-sm">Recorrência</label>
                    <select id="taskRecurrenceType" class="w-full bg-slate-700 text-white px-3 py-2 rounded-lg border border-slate-600 text-sm">
                        ${RECURRENCE_OPTIONS.map(option => {
                            const selected = (InteractionState.modalState.selectedRecurrenceType === option.value) ? ' selected' : '';
                            return `<option value="${option.value}"${selected}>${option.label}</option>`;
                        }).join('')}
                    </select>
                </div>
                <div>
                    <label class="block text-slate-300 mb-1 text-sm">Cor do Card</label>
                    <div class="flex gap-2 flex-wrap mb-2">
                        ${CARD_COLORS.map((color, index) => {
                            const selected = (InteractionState.modalState.selectedCardColor === color.value) ? ' selected' : '';
                            return `<div id="color-${index}" onclick="ModalSystem.selectCardColor('${color.value}')" class="color-option ${selected}" style="background:${color.value}" title="${color.label}"></div>`;
                        }).join('')}
                        <div class="color-option custom-color-picker" onclick="ModalSystem.openCustomColorPicker()" style="background: conic-gradient(from 0deg, red, yellow, lime, cyan, blue, magenta, red); border: 2px solid var(--cosmic-primary); position: relative;" title="Cor personalizada">
                            <span style="position: absolute; top: 50%; left: 50%; transform: translate(-50%, -50%); color: white; font-size: 14px; font-weight: bold;">+</span>
                        </div>
                        <input type="color" id="customColorInput" style="display: none; width: 0; height: 0;" onchange="ModalSystem.applyCustomCardColor(this.value)">
                    </div>
                    <div class="text-slate-400 text-xs">Cor selecionada: <span id="selectedColorHex">${InteractionState.modalState.selectedCardColor || '#313a45'}</span></div>
                </div>
                <div class="border-t border-slate-700 pt-3">
                    <label class="block text-slate-300 mb-2 text-sm">Subitens</label>
                    <div id="subtasksContainer" class="space-y-2 mb-2 max-h-40 overflow-y-auto scroll-dark"></div>
                    <div class="flex gap-2">
                        <input type="text" id="newSubtaskInput" class="flex-1 bg-slate-700 text-white px-3 py-2 rounded-lg border border-slate-600 text-sm" placeholder="Nome do subitem">
                        <button onclick="ModalSystem.createSubtaskFromInput()" class="cosmic-btn-small">+ Adicionar</button>
                    </div>
                </div>
            </div>
        `;

        ModalManager.createModal(isEdit ? 'Editar Tarefa' : 'Nova Tarefa', content, [
            { text: 'Cancelar', primary: false, action: () => null },
            { text: isEdit ? 'Salvar' : 'Adicionar', primary: true, action: async () => {
                const resultado = await ModalSystem.saveTaskChanges(isEdit ? task.id : null);
                return resultado;
            } }
        ]).then(() => {
            ModalSystem.renderSubtasksList();
            requestAnimationFrame(() => {
                CARD_COLORS.forEach((color, index) => {
                    const element = document.getElementById('color-' + index);
                    if (element) {
                        if (color.value === InteractionState.modalState.selectedCardColor) {
                            element.classList.add('selected');
                        } else {
                            element.classList.remove('selected');
                        }
                    }
                });
                const titleInput = document.getElementById('taskTitle');
                if (titleInput) titleInput.focus();
                const subtaskInput = document.getElementById('newSubtaskInput');
                if (subtaskInput) {
                    subtaskInput.addEventListener('keypress', function(e) {
                        if (e.key === 'Enter') ModalSystem.createSubtaskFromInput();
                    });
                }
                const modalDialog = document.querySelector('.modal-dialog');
                if (modalDialog) {
                    modalDialog.addEventListener('keydown', function(e) {
                        if (e.key === 'Enter' && e.ctrlKey) {
                            e.preventDefault();
                            const saveButton = modalDialog.querySelector('.cosmic-btn');
                            if (saveButton) saveButton.click();
                        }
                    });
                }
            });
        });
    },

    setTaskDueDate(days) {
        const element = document.getElementById('taskDueDate');
        if (!element) return;
        if (days === null) { element.value = ''; return; }
        const today = new Date();
        element.value = Utils.addDaysToDate(today, days);
    },

    renderSubtasksList() {
        const container = document.getElementById('subtasksContainer');
        if (!container) return;
        if (!InteractionState.modalState.subtasks || InteractionState.modalState.subtasks.length === 0) {
            container.innerHTML = '<div class="text-slate-500 text-xs text-center py-2">Nenhum subitem adicionado</div>';
            return;
        }
        let html = '';
        InteractionState.modalState.subtasks.forEach((subtask, index) => {
            html += '<div class="flex items-center gap-2 bg-slate-700/50 p-2 rounded">';
            html += '<div class="flex-1 text-white text-sm">' + Utils.sanitizeHtmlForDisplay(subtask.text) + (subtask.isLink ? ' 🔗' : '') + '</div>';
            html += '<button onclick="ModalSystem.toggleSubtaskLinkStatus(' + index + ')" class="cosmic-btn-small" title="' + (subtask.isLink ? 'Remover link' : 'Tornar link') + '">🔗</button>';
            html += '<button onclick="ModalSystem.updateSubtaskTextFromModal(' + index + ')" class="cosmic-btn-small" title="Editar">✏️</button>';
            html += '<button onclick="ModalSystem.deleteSubtaskFromModal(' + index + ')" class="cosmic-btn-small" title="Excluir">✕</button>';
            html += '</div>';
        });
        container.innerHTML = html;
    },

    createSubtaskFromInput() {
        const input = document.getElementById('newSubtaskInput');
        if (!input) return;
        const text = input.value.trim();
        if (!text) return;
        InteractionState.modalState.subtasks.push({
            id: Date.now(),
            text: text,
            isCompleted: false,
            isLink: false
        });
        input.value = '';
        this.renderSubtasksList();
        input.focus();
    },

    async updateSubtaskTextFromModal(index) {
        const subtask = InteractionState.modalState.subtasks[index];
        const newText = await ModalManager.prompt('Editar Subitem', 'Nome do subitem', subtask.text);
        if (!newText || !newText.trim()) return;
        InteractionState.modalState.subtasks[index].text = newText.trim();
        this.renderSubtasksList();
    },

    toggleSubtaskLinkStatus(index) {
        InteractionState.modalState.subtasks[index].isLink = !InteractionState.modalState.subtasks[index].isLink;
        this.renderSubtasksList();
    },

    deleteSubtaskFromModal(index) {
        InteractionState.modalState.subtasks.splice(index, 1);
        this.renderSubtasksList();
    },

    selectCardColor(color) {
        InteractionState.modalState.selectedCardColor = color;
        CARD_COLORS.forEach((cardColor, index) => {
            const element = document.getElementById('color-' + index);
            if (!element) return;
            if (cardColor.value === color) {
                element.classList.add('selected');
            } else {
                element.classList.remove('selected');
            }
        });
        const customPicker = document.querySelector('.custom-color-picker');
        if (customPicker) customPicker.style.boxShadow = '';
        const colorHexElement = document.getElementById('selectedColorHex');
        if (colorHexElement) colorHexElement.textContent = color;
    },

    openCustomColorPicker() {
        const customButton = document.querySelector('.custom-color-picker');
        if (!customButton) return;
        const rect = customButton.getBoundingClientRect();
        let colorInput = document.getElementById('customColorInput');
        if (!colorInput) {
            colorInput = document.createElement('input');
            colorInput.type = 'color';
            colorInput.id = 'customColorInput';
            colorInput.style.position = 'fixed';
            colorInput.style.left = (rect.right + 10) + 'px';
            colorInput.style.top = rect.top + 'px';
            colorInput.style.zIndex = '100000';
            colorInput.style.opacity = '0';
            colorInput.style.width = '40px';
            colorInput.style.height = '40px';
            document.body.appendChild(colorInput);
        }
        colorInput.value = InteractionState.modalState.selectedCardColor || '#313a45';
        colorInput.onchange = (e) => {
            ModalSystem.applyCustomCardColor(e.target.value);
            document.body.removeChild(colorInput);
        };
        colorInput.click();
    },

    applyCustomCardColor(color) {
        if (!color) return;
        InteractionState.modalState.selectedCardColor = color;
        CARD_COLORS.forEach((cardColor, index) => {
            const element = document.getElementById('color-' + index);
            if (element) element.classList.remove('selected');
        });
        const customPicker = document.querySelector('.custom-color-picker');
        if (customPicker) {
            customPicker.style.boxShadow = '0 0 0 3px #fff, 0 0 8px 6px rgba(79,70,229,0.5)';
        }
        const colorHexElement = document.getElementById('selectedColorHex');
        if (colorHexElement) colorHexElement.textContent = color;
    },

    createNewTagFromInput() {
        const input = document.getElementById('newTagInput');
        if (!input || !input.value.trim()) return;
        const newTag = input.value.trim();
        if (Utils.createNewTag(newTag)) {
            this.updateTagsDisplayInModal();
        }
        input.value = '';
    },

    updateTagsDisplayInModal() {
        const container = document.getElementById('tagsContainer');
        if (!container) return;
        let html = '';
        AppSettings.availableTags.forEach(tag => {
            const isSelected = InteractionState.modalState.selectedTags.includes(tag);
            html += `<span class="tag ${isSelected ? 'selected' : ''}" onclick="ModalSystem.toggleTaskTagSelection('${Utils.escapeTextForSingleQuote(tag)}')">${Utils.sanitizeHtmlForDisplay(tag)}<span class="tag-remove" onclick="event.stopPropagation(); ModalSystem.deleteTagFromSystem('${Utils.escapeTextForSingleQuote(tag)}')">✕</span></span>`;
        });
        container.innerHTML = html;
    },

    toggleTaskTagSelection(tag) {
        const index = InteractionState.modalState.selectedTags.indexOf(tag);
        if (index === -1) {
            InteractionState.modalState.selectedTags.push(tag);
        } else {
            InteractionState.modalState.selectedTags.splice(index, 1);
        }
        const tagElements = document.querySelectorAll('#tagsContainer .tag');
        tagElements.forEach(tagElement => {
            const tagText = tagElement.textContent.replace('✕', '').trim();
            if (tagText === tag) {
                tagElement.classList.toggle('selected');
            }
        });
    },

    async deleteTagFromSystem(tag) {
        const confirmed = await ModalManager.confirm('Excluir Tag', `Deseja realmente excluir a tag "${tag}"? Esta ação removerá a tag de todas as tarefas.`);
        if (!confirmed) return;
        Utils.deleteTagFromSystem(tag);
        const task = TaskState.tasks.find(t => t.id === InteractionState.modalState.taskId);
        if (task) this.displayTaskModal(task);
        else this.displayTaskModal();
    },

    async saveTaskChanges(id) {
        console.log('[ModalSystem] Salvando mudanças da tarefa, ID:', id);
        const titleInput = document.getElementById('taskTitle');
        const columnTypeInput = document.getElementById('taskColumnType');
        const dueDateElement = document.getElementById('taskDueDate');
        const recurrenceTypeElement = document.getElementById('taskRecurrenceType');
        const descriptionElement = document.getElementById('taskDescription');

        const taskData = {
            title: titleInput?.value.trim() || '',
            columnType: columnTypeInput?.value.trim() || '',
            cardColor: InteractionState.modalState.selectedCardColor || '#313a45',
            subtasks: InteractionState.modalState.subtasks || [],
            dueDate: dueDateElement?.value || null,
            recurrenceType: recurrenceTypeElement?.value || 'none',
            description: descriptionElement?.value.trim() || '',
            tags: InteractionState.modalState.selectedTags || [],
	    hasExplicitDate: !!(dueDateElement?.value)
        };

        const errors = [];
        if (!taskData.title || taskData.title.length === 0) {
            errors.push({ field: 'taskTitle', message: '❌ Título da tarefa é obrigatório' });
        }
        if (!taskData.columnType || taskData.columnType.length === 0) {
            errors.push({ field: 'taskColumnType', message: '❌ Tipo da coluna é obrigatório' });
        }

        if (errors.length > 0) {
            console.warn('[ModalSystem] Validação falhou:', errors);
            document.querySelectorAll('.validation-error').forEach(el => el.classList.remove('validation-error'));
            document.querySelectorAll('.error-message').forEach(el => el.remove());
            errors.forEach(error => {
                const fieldElement = document.getElementById(error.field);
                if (fieldElement) {
                    fieldElement.classList.add('validation-error');
                    const errorMsg = document.createElement('div');
                    errorMsg.className = 'error-message';
                    errorMsg.textContent = error.message;
                    fieldElement.parentNode.insertBefore(errorMsg, fieldElement.nextSibling);
                    if (errors[0].field === error.field) {
                        fieldElement.focus();
                        const modalDialog = document.querySelector('.modal-dialog');
                        if (modalDialog) {
                            modalDialog.style.animation = 'shake 0.3s ease-in-out';
                            setTimeout(() => modalDialog.style.animation = '', 300);
                        }
                    }
                }
            });
            return false;
        }

        try {
            if (id && id !== null) {
                TaskDataManager.updateTask(id, taskData);
            } else {
                TaskDataManager.createTask(taskData);
            }
            ModalManager.closeModal();
            EventBus.emit('render:required');
            NotificationSystem.show(id ? '✅ Tarefa atualizada com sucesso' : '✅ Tarefa criada com sucesso', 2000);
            return true;
        } catch (error) {
            console.error('[ModalSystem] Erro ao salvar tarefa:', error);
            await ModalManager.alert('Erro', error.message);
            if (error.message.includes('título')) titleInput?.focus();
            else if (error.message.includes('coluna')) columnTypeInput?.focus();
            return false;
        }
    }
};

window.ModalSystem = ModalSystem;