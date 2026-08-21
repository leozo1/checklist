// js/shortcuts.js
// ===== SHORTCUT SYSTEM =====
const ShortcutSystem = {
    init() {
        document.addEventListener('keydown', this.handleKeyDown.bind(this));
        const attachHelpButton = () => {
            const helpBtn = document.getElementById('floating-help-btn');
            if (helpBtn) {
                const newBtn = helpBtn.cloneNode(true);
                helpBtn.parentNode.replaceChild(newBtn, helpBtn);
                newBtn.addEventListener('click', (e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    this.toggleShortcutsHelpOverlay();
                });
            }
        };
        if (document.readyState === 'loading') {
            document.addEventListener('DOMContentLoaded', attachHelpButton);
        } else {
            attachHelpButton();
        }
        EventBus.on('render:required', () => setTimeout(attachHelpButton, 100));
        console.log('[ShortcutSystem] Inicializado');
    },

    handleKeyDown(e) {
        const activeElement = document.activeElement;
        const isInputActive = activeElement && (activeElement.tagName === 'INPUT' || activeElement.tagName === 'TEXTAREA' || activeElement.tagName === 'SELECT');
        const isEditingContentEditable = activeElement && (activeElement.contentEditable === 'true' || activeElement.closest('[contenteditable="true"]'));

        if (e.key === 'ArrowUp' || e.key === 'ArrowDown' || e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
            if (isInputActive || isEditingContentEditable) return;
            e.preventDefault();
            if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
                const viewport = document.querySelector('.columns-viewport');
                const SCROLL_AMOUNT = 150;
                const DURATION = 300;
                const canScrollVertically = viewport && (viewport.scrollHeight > viewport.clientHeight);
                if (canScrollVertically) {
                    const currentY = viewport.scrollTop;
                    const maxY = viewport.scrollHeight - viewport.clientHeight;
                    const targetY = e.key === 'ArrowUp' ? Math.max(0, currentY - SCROLL_AMOUNT) : Math.min(maxY, currentY + SCROLL_AMOUNT);
                    this.smoothScrollElementVertical(viewport, targetY, DURATION);
                } else {
                    const currentPosition = window.scrollY;
                    const maxPosition = document.documentElement.scrollHeight - window.innerHeight;
                    const targetPosition = e.key === 'ArrowUp' ? Math.max(0, currentPosition - SCROLL_AMOUNT) : Math.min(maxPosition, currentPosition + SCROLL_AMOUNT);
                    this.smoothScrollVertical(targetPosition, DURATION);
                }
                return;
            }
            if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
                const viewport = document.querySelector('.columns-viewport');
                if (viewport) {
                    const scrollAmount = 360;
                    const duration = 400;
                    const currentPosition = viewport.scrollLeft;
                    const targetPosition = e.key === 'ArrowLeft' ? Math.max(0, currentPosition - scrollAmount) : Math.min(viewport.scrollWidth - viewport.clientWidth, currentPosition + scrollAmount);
                    this.smoothScrollHorizontal(viewport, targetPosition, duration);
                }
            }
            return;
        }

        if (e.key === 'Escape') {
            const activeModal = document.querySelector('.modal-dialog');
            if (activeModal) {
                if (activeModal.classList.contains('calendar-modal-dialog')) CalendarSystem.close();
                else ModalManager.closeModal();
                return;
            }
            this.handleEscapeKey();
            return;
        }

        if (isInputActive) return;

        if (e.ctrlKey) {
            switch (e.key.toLowerCase()) {
                case 'm':
                    e.preventDefault();
                    Utils.preventOverlayOpenIfExists(() => ModalSystem.displayTaskModal());
                    break;
                case 'enter':
                    e.preventDefault();
                    Utils.preventOverlayOpenIfExists(() => TaskBusinessLogic.quickCreateTask());
                    break;
                case 's':
                    e.preventDefault();
                    Utils.preventOverlayOpenIfExists(() => Renderer.displaySettingsModal());
                    break;
                case 'p':
                    e.preventDefault();
                    Utils.preventOverlayOpenIfExists(() => ProfileManager.showMenu());
                    break;
                case 'n':
                    e.preventDefault();
                    Utils.preventOverlayOpenIfExists(() => StickyNotesManager.createNote());
                    break;
                case 'f':
                    e.preventDefault();
                    SearchSystem.focusInput();
                    break;
                case 'z':
                    e.preventDefault();
                    UndoManager.undo();
                    break;
            }
        }

        if (e.key === 'Enter' && !e.ctrlKey) {
            const modal = document.querySelector('.modal-dialog');
            if (modal) {
                const activeElement = document.activeElement;
                const isTextInput = activeElement && (activeElement.tagName === 'INPUT' && activeElement.type === 'text') || activeElement.tagName === 'TEXTAREA';
                if (!isTextInput) {
                    const primaryButton = modal.querySelector('.cosmic-btn');
                    if (primaryButton) primaryButton.click();
                }
            }
        }
    },

    smoothScrollElementVertical(element, targetY, duration) {
        const startY = element.scrollTop;
        const distance = targetY - startY;
        const startTime = performance.now();
        const easeInOutCubic = (t) => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
        const animate = (currentTime) => {
            const elapsed = currentTime - startTime;
            const progress = Math.min(elapsed / duration, 1);
            const eased = easeInOutCubic(progress);
            element.scrollTop = startY + distance * eased;
            if (progress < 1) requestAnimationFrame(animate);
        };
        requestAnimationFrame(animate);
    },

    smoothScrollVertical(targetY, duration) {
        const startY = window.scrollY;
        const distance = targetY - startY;
        const startTime = performance.now();
        const easeInOutCubic = (t) => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
        const animateScroll = (currentTime) => {
            const elapsed = currentTime - startTime;
            const progress = Math.min(elapsed / duration, 1);
            const eased = easeInOutCubic(progress);
            window.scrollTo(0, startY + (distance * eased));
            if (progress < 1) requestAnimationFrame(animateScroll);
        };
        requestAnimationFrame(animateScroll);
    },

    smoothScrollHorizontal(element, targetX, duration) {
        const startX = element.scrollLeft;
        const distance = targetX - startX;
        const startTime = performance.now();
        const easeInOutCubic = (t) => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
        const animateScroll = (currentTime) => {
            const elapsed = currentTime - startTime;
            const progress = Math.min(elapsed / duration, 1);
            const eased = easeInOutCubic(progress);
            element.scrollLeft = startX + (distance * eased);
            if (progress < 1) requestAnimationFrame(animateScroll);
        };
        requestAnimationFrame(animateScroll);
    },

    handleEscapeKey() {
        if (UIState.isShowingShortcutsHelp) {
            UIState.isShowingShortcutsHelp = false;
            Renderer.renderCompleteInterface();
        } else if (UIState.openMenuInstances.taskMenu.id !== null || UIState.openMenuInstances.subtaskMenu.taskId !== null || UIState.openMenuInstances.columnMenu.columnType !== null) {
            UIState.openMenuInstances.taskMenu.id = null;
            UIState.openMenuInstances.subtaskMenu = { taskId: null, subId: null, coords: { top: 0, left: 0 } };
            UIState.openMenuInstances.columnMenu = { columnType: null, coords: { top: 0, left: 0 } };
            MenuSystem.renderAllMenus();
        } else if (document.getElementById('modal-container').innerHTML) {
            ModalManager.closeModal();
        }
    },

    toggleShortcutsHelpOverlay() {
        UIState.isShowingShortcutsHelp = !UIState.isShowingShortcutsHelp;
        Renderer.renderCompleteInterface();
    },

    renderShortcutsHelpOverlay() {
        if (!UIState.isShowingShortcutsHelp) return '';
        return `
            <div class="shortcuts-overlay" onclick="ShortcutSystem.toggleShortcutsHelpOverlay()">
                <div class="shortcuts-content" onclick="event.stopPropagation()">
                    <div class="flex justify-between items-center mb-4">
                        <h2 class="text-xl font-bold">Atalhos de Teclado</h2>
                        <button onclick="ShortcutSystem.toggleShortcutsHelpOverlay()" class="text-slate-400 hover:text-white text-2xl">&times;</button>
                    </div>
                    <div class="space-y-2">
                        <div class="shortcut-item"><span>Nova Tarefa (Modal Completo)</span><kbd class="shortcut-key">Ctrl + M</kbd></div>
                        <div class="shortcut-item"><span>Nova Tarefa Rápida</span><kbd class="shortcut-key">Ctrl + Enter</kbd></div>
                        <div class="shortcut-item"><span>Configurações</span><kbd class="shortcut-key">Ctrl + S</kbd></div>
                        <div class="shortcut-item"><span>Gerenciador de Perfis</span><kbd class="shortcut-key">Ctrl + P</kbd></div>
                        <div class="shortcut-item"><span>Mostrar/Ocultar Ajuda</span><kbd class="shortcut-key">ESC</kbd></div>
                        <div class="shortcut-item"><span>Confirmar em Modais</span><kbd class="shortcut-key">Enter</kbd></div>
                        <div class="shortcut-item"><span>Rolagem Horizontal</span><kbd class="shortcut-key">← →</kbd></div>
                        <div class="shortcut-item"><span>Rolagem Vertical</span><kbd class="shortcut-key">↑ ↓</kbd></div>
                    </div>
                    <div class="mt-5">
                        <h3 class="text-sm font-bold mb-2">Comandos úteis no console F12</h3>
                        <div class="console-command-list">
                            <code>Utils.getCompleteSystemStatus()</code>
                            <code>Utils.getGeneralStatistics()</code>
                            <code>Utils.getTasksRequiringAttention()</code>
                            <code>Utils.validateSystemDataIntegrity()</code>
                            <code>Utils.logDetailedRecurrenceStatus(taskId)</code>
                            <code>Utils.exportRecurrenceDataForAnalysis()</code>
                            <code>Utils.clearAllActiveTagFilters()</code>
                            <code>StorageManager.exportBackup()</code>
                            <code>PomodoroSystem.startOrStop(taskId)</code>
                        </div>
                        <p class="text-xs text-slate-400 mt-2">Substitua <code>taskId</code> pelo ID exibido nos dados da tarefa.</p>
                    </div>
                    <div class="mt-4 flex justify-end">
                        <button onclick="ShortcutSystem.toggleShortcutsHelpOverlay()" class="cosmic-btn-secondary">Fechar</button>
                    </div>
                </div>
            </div>
        `;
    }
};

window.ShortcutSystem = ShortcutSystem;