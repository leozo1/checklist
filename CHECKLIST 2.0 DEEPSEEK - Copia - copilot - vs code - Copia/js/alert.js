// js/alert.js
// ===== ALERT SYSTEM - PALETA DARKCOSMIC MELLHORADA =====
const AlertSystem = {
    show() {
        const overdue = TaskBusinessLogic.getOverdueTasksAcrossProfiles();
        const dueToday = TaskBusinessLogic.getDueTodayTasksAcrossProfiles();

        let content = '';

        // --- Tarefas Vencidas ---
        if (overdue.length > 0) {
            content += `
                <div class="mb-5">
                    <div class="flex items-center justify-between mb-2.5 px-1">
                        <div class="flex items-center gap-2">
                            <span class="w-2 h-2 rounded-full bg-rose-500 animate-pulse"></span>
                            <h3 class="text-rose-400 font-semibold text-sm tracking-wide uppercase">Vencidas</h3>
                        </div>
                        <span class="px-2 py-0.5 text-xs font-semibold rounded-full bg-rose-500/10 text-rose-400 border border-rose-500/20">${overdue.length}</span>
                    </div>
                    <div class="space-y-2 max-h-52 overflow-y-auto scroll-dark pr-1">
                        ${overdue.map(task => this._buildTaskCard(task, 'overdue')).join('')}
                    </div>
                </div>
            `;
        } else {
            content += `
                <div class="mb-5 p-3.5 bg-slate-800/40 rounded-xl border border-slate-700/40 text-center backdrop-blur-sm">
                    <span class="text-slate-400 text-xs font-medium flex items-center justify-center gap-1.5">
                        <svg class="w-4 h-4 text-emerald-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7"></path></svg>
                        Nenhuma tarefa vencida
                    </span>
                </div>
            `;
        }

        // --- Tarefas que Vencem Hoje ---
        if (dueToday.length > 0) {
            content += `
                <div class="mb-5">
                    <div class="flex items-center justify-between mb-2.5 px-1">
                        <div class="flex items-center gap-2">
                            <span class="w-2 h-2 rounded-full bg-amber-400"></span>
                            <h3 class="text-amber-400 font-semibold text-sm tracking-wide uppercase">Vencem Hoje</h3>
                        </div>
                        <span class="px-2 py-0.5 text-xs font-semibold rounded-full bg-amber-500/10 text-amber-400 border border-amber-500/20">${dueToday.length}</span>
                    </div>
                    <div class="space-y-2 max-h-52 overflow-y-auto scroll-dark pr-1">
                        ${dueToday.map(task => this._buildTaskCard(task, 'due-today')).join('')}
                    </div>
                </div>
            `;
        } else {
            content += `
                <div class="mb-5 p-3.5 bg-slate-800/40 rounded-xl border border-slate-700/40 text-center backdrop-blur-sm">
                    <span class="text-slate-400 text-xs font-medium flex items-center justify-center gap-1.5">
                        <svg class="w-4 h-4 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 002-2H5a2 2 0 00-2 2v12a2 2 0 002 2z"></path></svg>
                        Nenhuma tarefa para hoje
                    </span>
                </div>
            `;
        }

        // --- Rodapé ---
        const totalAlerts = overdue.length + dueToday.length;
        const formattedDate = new Date().toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' });
        
        content += `
            <div class="mt-2 pt-3 border-t border-slate-700/50 flex justify-between items-center text-slate-400 text-xs">
                <span>Alertas pendentes: <strong class="text-slate-200 font-semibold">${totalAlerts}</strong></span>
                <span class="capitalize text-slate-500">${formattedDate}</span>
            </div>
        `;

        ModalManager.createModal(
            'Central de Alertas',
            content,
            [
                { text: 'Entendido', primary: true, action: () => true }
            ]
        );
    },

    // --- Card de Tarefa Estilizado no Padrão DarkCosmic ---
    _buildTaskCard(task, type) {
        const isOverdue = type === 'overdue';
        const accentColor = isOverdue ? 'border-l-rose-500' : 'border-l-amber-400';
        const badgeStyle = isOverdue 
            ? 'bg-rose-500/10 text-rose-300 border-rose-500/20' 
            : 'bg-amber-500/10 text-amber-300 border-amber-500/20';
        const badgeText = isOverdue ? 'Atrasada' : 'Hoje';

        const profileName = task.__profile || 'Principal';
        const dueDateFormatted = Utils.formatDueDateForDisplay(task.dueDate) || 'Sem data';

        return `
            <div class="bg-slate-800/50 hover:bg-slate-800/80 border border-slate-700/50 border-l-4 ${accentColor} rounded-r-xl p-3 backdrop-blur-md transition-all duration-200">
                <div class="flex items-start justify-between gap-3">
                    <div class="flex-1 min-w-0">
                        <div class="font-medium text-sm text-slate-200 truncate" title="${Utils.sanitizeHtmlForDisplay(task.title)}">
                            ${Utils.sanitizeHtmlForDisplay(task.title)}
                        </div>
                        
                        <div class="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1.5 text-xs text-slate-400">
                            <span class="flex items-center gap-1 text-slate-400">
                                <svg class="w-3.5 h-3.5 text-slate-500" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10"></path></svg>
                                ${Utils.sanitizeHtmlForDisplay(task.columnType)}
                            </span>
                            <span class="flex items-center gap-1 text-slate-400">
                                <svg class="w-3.5 h-3.5 text-slate-500" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 002-2H5a2 2 0 00-2 2v12a2 2 0 002 2z"></path></svg>
                                ${dueDateFormatted}
                            </span>
                            <span class="flex items-center gap-1 text-slate-400">
                                <svg class="w-3.5 h-3.5 text-slate-500" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z"></path></svg>
                                ${Utils.sanitizeHtmlForDisplay(Utils.truncateTextWithEllipsis(profileName, 15))}
                            </span>
                        </div>
                    </div>

                    <span class="flex-shrink-0 px-2 py-0.5 rounded-full text-[11px] font-medium border ${badgeStyle}">
                        ${badgeText}
                    </span>
                </div>

                ${task.description ? `
                    <div class="mt-2 text-xs text-slate-400/80 line-clamp-2 pl-0.5 border-t border-slate-700/30 pt-1.5">
                        ${Utils.sanitizeHtmlForDisplay(task.description)}
                    </div>
                ` : ''}
            </div>
        `;
    }
};

window.AlertSystem = AlertSystem;