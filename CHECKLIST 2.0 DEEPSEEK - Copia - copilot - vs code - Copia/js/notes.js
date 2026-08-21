// js/notes.js
// ===== STICKY NOTES MANAGER =====
const StickyNotesManager = {
    notes: [],
    draggedNote: null,
    dragOffset: { x: 0, y: 0 },
    nextColor: 0,
    colors: ['yellow', 'pink', 'blue', 'green'],

    init() {
        this.loadNotes();
        this.renderAllNotes();
        this.updateButtonBadge();
        console.log('[StickyNotesManager] Inicializado com', this.notes.length, 'notas');
        // Associar botão de criar nota
        const addBtn = document.getElementById('add-note-btn');
        if (addBtn) {
            addBtn.onclick = () => this.createNote();
        }
    },

    loadNotes() {
        try {
            const saved = localStorage.getItem('sticky-notes');
            if (saved) {
                this.notes = JSON.parse(saved);
            }
        } catch (error) {
            console.error('[StickyNotesManager] Erro ao carregar notas:', error);
            this.notes = [];
        }
    },

    saveNotes() {
        try {
            localStorage.setItem('sticky-notes', JSON.stringify(this.notes));
        } catch (error) {
            console.error('[StickyNotesManager] Erro ao salvar notas:', error);
        }
    },

    createNote() {
        try {
            const note = {
                id: Date.now(),
                title: 'Nota Rápida',
                content: '',
                x: window.innerWidth / 2 - 125,
                y: window.innerHeight / 2 - 100,
                width: 250,
                height: 150,
                savedHeight: 150,
                color: this.colors[this.nextColor],
                isMinimized: false,
                createdAt: new Date().toISOString()
            };
            this.nextColor = (this.nextColor + 1) % this.colors.length;
            this.notes.push(note);
            this.saveNotes();
            this.renderNote(note);
            this.updateButtonBadge();
            setTimeout(() => {
                const noteElement = document.querySelector(`[data-note-id="${note.id}"] .sticky-note-content`);
                if (noteElement) noteElement.focus();
            }, 100);
            NotificationSystem.show('📝 Nota criada! Arraste pelo ícone ⋮⋮', 2000);
        } catch (error) {
            console.error('[StickyNotesManager] Erro ao criar nota:', error);
            NotificationSystem.show('❌ Erro ao criar nota', 3000);
        }
    },

    deleteNote(noteId) {
        const noteElement = document.querySelector(`[data-note-id="${noteId}"]`);
        if (noteElement) {
            noteElement.style.animation = 'notePopIn 0.2s ease-out reverse';
            setTimeout(() => {
                this.notes = this.notes.filter(note => note.id !== noteId);
                this.saveNotes();
                if (noteElement.parentNode) noteElement.remove();
                this.updateButtonBadge();
            }, 200);
        }
    },

    toggleMinimize(noteId) {
        const note = this.notes.find(n => n.id === noteId);
        if (!note) return;
        const noteElement = document.querySelector(`[data-note-id="${noteId}"]`);
        if (!noteElement) return;
        if (note.isMinimized) {
            note.isMinimized = false;
            noteElement.classList.remove('minimized');
            noteElement.style.height = (note.savedHeight || 150) + 'px';
            noteElement.style.resize = 'both';
        } else {
            note.savedHeight = noteElement.offsetHeight;
            note.isMinimized = true;
            noteElement.classList.add('minimized');
            noteElement.style.height = '40px';
            noteElement.style.resize = 'none';
        }
        this.saveNotes();
        this.updateMinimizeButton(noteId, note.isMinimized);
    },

    updateMinimizeButton(noteId, isMinimized) {
        const noteElement = document.querySelector(`[data-note-id="${noteId}"]`);
        if (!noteElement) return;
        const btn = noteElement.querySelector('.sticky-note-minimize-btn');
        if (btn) {
            btn.innerHTML = isMinimized ? '🗖' : '🗕';
            btn.title = isMinimized ? 'Maximizar' : 'Minimizar';
        }
    },

    updateNoteContent(noteId, element) {
        const note = this.notes.find(n => n.id === noteId);
        if (note) {
            note.content = element.innerHTML;
            this.saveNotes();
        }
    },

    updateNoteTitle(noteId, title) {
        const note = this.notes.find(n => n.id === noteId);
        if (note) {
            note.title = title || 'Nota Rápida';
            this.saveNotes();
        }
    },

    updateNotePosition(noteId, x, y) {
        const note = this.notes.find(n => n.id === noteId);
        if (note) {
            note.x = x;
            note.y = y;
            this.saveNotes();
        }
    },

    updateNoteSize(noteId, width, height) {
        const note = this.notes.find(n => n.id === noteId);
        if (note) {
            note.width = width;
            note.height = height;
            if (!note.isMinimized) note.savedHeight = height;
            this.saveNotes();
        }
    },

    handleDragStart(event, noteId) {
        event.preventDefault();
        event.stopPropagation();
        this.draggedNote = noteId;
        const noteElement = document.querySelector(`[data-note-id="${noteId}"]`);
        const rect = noteElement.getBoundingClientRect();
        this.dragOffset.x = event.clientX - rect.left;
        this.dragOffset.y = event.clientY - rect.top;
        noteElement.classList.add('dragging');
        noteElement.style.zIndex = '9999';
        this.boundHandleDragMove = this.handleDragMove.bind(this);
        this.boundHandleDragEnd = this.handleDragEnd.bind(this);
        document.addEventListener('mousemove', this.boundHandleDragMove, { passive: false });
        document.addEventListener('mouseup', this.boundHandleDragEnd);
        document.body.style.userSelect = 'none';
    },

    handleDragMove(event) {
        if (!this.draggedNote) return;
        event.preventDefault();
        const noteElement = document.querySelector(`[data-note-id="${this.draggedNote}"]`);
        if (!noteElement) return;
        const x = event.clientX - this.dragOffset.x;
        const y = event.clientY - this.dragOffset.y;
        const maxX = window.innerWidth - noteElement.offsetWidth;
        const maxY = window.innerHeight - noteElement.offsetHeight;
        const boundedX = Math.max(0, Math.min(x, maxX));
        const boundedY = Math.max(0, Math.min(y, maxY));
        noteElement.style.left = boundedX + 'px';
        noteElement.style.top = boundedY + 'px';
    },

    handleDragEnd(event) {
        if (!this.draggedNote) return;
        const noteElement = document.querySelector(`[data-note-id="${this.draggedNote}"]`);
        if (noteElement) {
            noteElement.classList.remove('dragging');
            noteElement.style.zIndex = '9000';
            const x = parseInt(noteElement.style.left);
            const y = parseInt(noteElement.style.top);
            this.updateNotePosition(this.draggedNote, x, y);
        }
        document.removeEventListener('mousemove', this.boundHandleDragMove);
        document.removeEventListener('mouseup', this.boundHandleDragEnd);
        document.body.style.userSelect = '';
        this.draggedNote = null;
    },

    handleResize(event, noteId) {
        const noteElement = document.querySelector(`[data-note-id="${noteId}"]`);
        if (noteElement) {
            const width = noteElement.offsetWidth;
            const height = noteElement.offsetHeight;
            this.updateNoteSize(noteId, width, height);
        }
    },

    renderNote(note) {
        const noteElement = document.createElement('div');
        noteElement.className = `sticky-note color-${note.color} ${note.isMinimized ? 'minimized' : ''} just-created`;
        noteElement.setAttribute('data-note-id', note.id);
        noteElement.style.left = note.x + 'px';
        noteElement.style.top = note.y + 'px';
        noteElement.style.width = (note.width || 250) + 'px';
        if (note.isMinimized) {
            noteElement.style.height = '40px';
            noteElement.style.resize = 'none';
        } else {
            noteElement.style.height = (note.height || 150) + 'px';
        }
        const content = note.content || '';
        noteElement.innerHTML = `
            <div class="sticky-note-header">
                <div class="sticky-note-drag-handle" onmousedown="StickyNotesManager.handleDragStart(event, ${note.id})" title="Arraste para mover">⋮⋮</div>
                <div class="sticky-note-title" contenteditable="true" onblur="StickyNotesManager.updateNoteTitle(${note.id}, this.textContent)" onclick="event.stopPropagation()" onmousedown="event.stopPropagation()">${Utils.sanitizeHtmlForDisplay(note.title)}</div>
                <div class="sticky-note-controls">
                    <button class="sticky-note-btn sticky-note-minimize-btn" onclick="StickyNotesManager.toggleMinimize(${note.id})" title="${note.isMinimized ? 'Maximizar' : 'Minimizar'}">${note.isMinimized ? '🗖' : '🗕'}</button>
                    <button class="sticky-note-btn" onclick="StickyNotesManager.deleteNote(${note.id})" title="Excluir">✕</button>
                </div>
            </div>
            <div class="sticky-note-content" contenteditable="true" onblur="StickyNotesManager.updateNoteContent(${note.id}, this)" onmousedown="event.stopPropagation()" onclick="event.stopPropagation()" onkeydown="event.stopPropagation()">${content}</div>
        `;
        document.body.appendChild(noteElement);
        const resizeObserver = new ResizeObserver(() => {
            if (!note.isMinimized) this.handleResize(null, note.id);
        });
        resizeObserver.observe(noteElement);
        setTimeout(() => noteElement.classList.remove('just-created'), 300);
    },

    updateButtonBadge() {
        const btn = document.getElementById('add-note-btn');
        if (!btn) return;
        const count = this.notes.length;
        btn.title = count > 0
            ? `Notas adesivas (${count} ativa${count !== 1 ? 's' : ''})`
            : 'Adicionar Nota Rápida';
        btn.textContent = count > 0 ? `📝${count}` : '📝';
    },

    renderAllNotes() {
        document.querySelectorAll('.sticky-note').forEach(note => note.remove());
        this.notes.forEach(note => this.renderNote(note));
        this.updateButtonBadge();
    }
};

window.StickyNotesManager = StickyNotesManager;