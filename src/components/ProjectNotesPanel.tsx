import React, { useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  BookmarkPlus,
  Check,
  Copy,
  ExternalLink,
  Layers,
  Link2,
  Pencil,
  Plus,
  Search,
  StickyNote,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import {
  Project,
  StudioNoteCategory,
  StudioNoteEntry,
  StudioWorkStageTemplate,
  TeamMember,
  WorkSubStage,
} from '../types';
import { formatDate, getTodayIso } from '../utils/calculations';
import {
  buildWorkStagesFromTemplate,
  createBlankNoteEntry,
  createWorkStageTemplateFromProject,
  STUDIO_NOTE_CATEGORIES,
} from '../utils/studioTemplates';
import { copyToClipboard } from '../utils/storage';

interface ProjectWorkStageTemplateBarProps {
  studioId: string;
  project: Project;
  team: TeamMember[];
  workStageTemplates: StudioWorkStageTemplate[];
  canEdit: boolean;
  onSaveWorkStageTemplate: (tpl: StudioWorkStageTemplate, isNew: boolean) => void;
  onApplyStages: (nextStages: WorkSubStage[], templateName: string) => void;
  onOpenLibraryStages?: () => void;
  onNotify: (text: string, type?: 'default' | 'error') => void;
}

export const ProjectWorkStageTemplateBar: React.FC<ProjectWorkStageTemplateBarProps> = ({
  studioId,
  project,
  team,
  workStageTemplates,
  canEdit,
  onSaveWorkStageTemplate,
  onApplyStages,
  onOpenLibraryStages,
  onNotify,
}) => {
  const [selectedTplId, setSelectedTplId] = useState<string>(workStageTemplates[0]?.id || '');
  const [saveOpen, setSaveOpen] = useState(false);
  const [saveName, setSaveName] = useState('');
  const [saveDesc, setSaveDesc] = useState('');
  const [saveError, setSaveError] = useState<string | null>(null);
  const [pendingApplyTpl, setPendingApplyTpl] = useState<StudioWorkStageTemplate | null>(null);
  const saveLockRef = useRef(false);

  if (!canEdit) return null;

  const activeTemplate =
    workStageTemplates.find((t) => t.id === selectedTplId) || workStageTemplates[0] || null;

  const handleRequestApply = () => {
    if (!activeTemplate) return;
    if ((project.workStages || []).length > 0) {
      setPendingApplyTpl(activeTemplate);
      return;
    }
    const nextStages = buildWorkStagesFromTemplate(activeTemplate, project, team);
    onApplyStages(nextStages, activeTemplate.name);
  };

  const confirmApply = () => {
    if (!pendingApplyTpl) return;
    const nextStages = buildWorkStagesFromTemplate(pendingApplyTpl, project, team);
    onApplyStages(nextStages, pendingApplyTpl.name);
    setPendingApplyTpl(null);
  };

  const handleSaveCurrentAsTemplate = (e: React.FormEvent) => {
    e.preventDefault();
    if (saveLockRef.current) return;
    const clean = saveName.trim();
    if (!clean) {
      setSaveError('Введите название шаблона этапов');
      return;
    }
    saveLockRef.current = true;
    const tpl = createWorkStageTemplateFromProject(project, team, clean, studioId, saveDesc);
    onSaveWorkStageTemplate(tpl, true);
    setSaveOpen(false);
    setSaveName('');
    setSaveDesc('');
    setSaveError(null);
    setSelectedTplId(tpl.id);
    window.setTimeout(() => {
      saveLockRef.current = false;
    }, 500);
  };

  return (
    <div className="bento-card space-y-3 p-4">
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2 text-xs font-bold text-[#0F2936]">
          <Layers className="h-4 w-4 text-[#0D9488]" />
          <span>Шаблоны этапов работ студии</span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {workStageTemplates.length > 0 ? (
            <>
              <select
                value={activeTemplate?.id || ''}
                onChange={(e) => setSelectedTplId(e.target.value)}
                aria-label="Выбрать шаблон этапов работ"
                className="h-8 max-w-full rounded-xl border border-[#0EA5E9]/22 bg-white px-2.5 text-xs text-[#0F2936]"
              >
                {workStageTemplates.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} ({t.stages.length} эт.)
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={handleRequestApply}
                className="btn-pulse h-8 rounded-full px-3 text-[11px] font-semibold whitespace-nowrap"
              >
                Применить шаблон
              </button>
            </>
          ) : (
            <span className="text-[11px] text-[#547585]">Шаблонов этапов пока нет</span>
          )}

          <button
            type="button"
            onClick={() => {
              setSaveName(`Этапы · ${project.name}`);
              setSaveError(null);
              setSaveOpen((v) => !v);
            }}
            className="inline-flex h-8 items-center gap-1 rounded-full border border-[#0D9488]/30 bg-[#F0FDFA] px-3 text-[11px] font-semibold text-[#0F766E] hover:bg-[#0D9488] hover:text-white whitespace-nowrap"
          >
            <BookmarkPlus className="h-3.5 w-3.5" />
            Сохранить как мой шаблон
          </button>

          {onOpenLibraryStages && (
            <button
              type="button"
              onClick={onOpenLibraryStages}
              className="h-8 rounded-full border border-[#0EA5E9]/20 bg-white px-3 text-[11px] font-medium text-[#4C6D7C] hover:border-[#0284C7] hover:text-[#0284C7] whitespace-nowrap"
            >
              Все шаблоны
            </button>
          )}
        </div>
      </div>

      {/* Inline confirmation before overwriting existing stages */}
      {pendingApplyTpl && (
        <div className="rounded-xl border border-amber-300 bg-amber-50/90 p-3 text-xs text-[#78350F]">
          <div className="font-semibold">
            Заменить текущие этапы ({project.workStages.length}) шаблоном «{pendingApplyTpl.name}»?
          </div>
          <p className="mt-0.5 text-[11px]">
            Существующие задачи диаграммы Ганта будут заменены на этапы из выбранного шаблона.
          </p>
          <div className="mt-2.5 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={confirmApply}
              className="rounded-full bg-[#0D9488] px-3.5 py-1.5 text-[11px] font-semibold text-white"
            >
              Да, применить шаблон
            </button>
            <button
              type="button"
              onClick={() => setPendingApplyTpl(null)}
              className="rounded-full border border-amber-300 bg-white px-3.5 py-1.5 text-[11px] font-medium text-[#78350F]"
            >
              Отмена
            </button>
          </div>
        </div>
      )}

      {/* Save current project stages as reusable template */}
      {saveOpen && (
        <form
          onSubmit={handleSaveCurrentAsTemplate}
          className="space-y-2.5 rounded-xl border border-[#0D9488]/25 bg-[#F6FBFD] p-3"
        >
          {saveError && (
            <div className="flex items-center gap-1.5 text-xs font-medium text-[#E11D48]">
              <AlertCircle className="h-3.5 w-3.5 shrink-0" />
              <span>{saveError}</span>
            </div>
          )}
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <input
              type="text"
              value={saveName}
              onChange={(e) => {
                setSaveName(e.target.value);
                if (saveError) setSaveError(null);
              }}
              placeholder="Название шаблона этапов *"
              className="h-8 rounded-lg border border-[#0EA5E9]/22 bg-white px-2.5 text-xs text-[#0F2936]"
            />
            <input
              type="text"
              value={saveDesc}
              onChange={(e) => setSaveDesc(e.target.value)}
              placeholder="Краткое описание (необязательно)"
              className="h-8 rounded-lg border border-[#0EA5E9]/22 bg-white px-2.5 text-xs text-[#0F2936]"
            />
          </div>
          <div className="flex flex-wrap justify-end gap-2">
            <button
              type="button"
              onClick={() => setSaveOpen(false)}
              className="h-8 rounded-full border border-[#0EA5E9]/20 bg-white px-3 text-xs text-[#4C6D7C]"
            >
              Отмена
            </button>
            <button
              type="submit"
              onClick={() => {
                if ((project.workStages || []).length === 0) {
                  onNotify('В проекте нет этапов: будет создан стартовый шаблон');
                }
              }}
              className="btn-pulse inline-flex h-8 items-center gap-1 rounded-full px-4 text-xs font-semibold"
            >
              <Check className="h-3.5 w-3.5" />
              Сохранить шаблон
            </button>
          </div>
        </form>
      )}
    </div>
  );
};

interface ProjectNotesPanelProps {
  studioId: string;
  project: Project;
  allNotes: StudioNoteEntry[];
  canEdit: boolean;
  onSaveNote: (note: StudioNoteEntry, isNew: boolean) => void;
  onDeleteNote: (note: StudioNoteEntry) => void;
  onInsertIntoWorkStageNote: (stageId: string, textToAppend: string) => void;
  onNotify: (text: string, type?: 'default' | 'error') => void;
}

function normalizeSafeUrl(url: string): string {
  const trimmed = url.trim();
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

export const ProjectNotesPanel: React.FC<ProjectNotesPanelProps> = ({
  studioId,
  project,
  allNotes,
  canEdit,
  onSaveNote,
  onDeleteNote,
  onInsertIntoWorkStageNote,
  onNotify,
}) => {
  const [viewScope, setViewScope] = useState<'project' | 'studio'>('project');
  const [search, setSearch] = useState('');
  const [editorOpen, setEditorOpen] = useState(false);
  const [isNew, setIsNew] = useState(true);
  const [draft, setDraft] = useState<StudioNoteEntry>(() =>
    createBlankNoteEntry(studioId, project.id)
  );
  const [error, setError] = useState<string | null>(null);
  const [targetStageId, setTargetStageId] = useState<string>(project.workStages?.[0]?.id || '');
  const saveLockRef = useRef(false);

  const projectNotes = useMemo(
    () => allNotes.filter((n) => n.projectId === project.id),
    [allNotes, project.id]
  );

  const studioSnippets = useMemo(() => allNotes.filter((n) => !n.projectId), [allNotes]);

  const visibleNotes = useMemo(() => {
    const base = viewScope === 'project' ? projectNotes : studioSnippets;
    const q = search.trim().toLowerCase();
    if (!q) return base;
    return base.filter(
      (n) =>
        n.title.toLowerCase().includes(q) ||
        n.content.toLowerCase().includes(q) ||
        n.tag.toLowerCase().includes(q)
    );
  }, [viewScope, projectNotes, studioSnippets, search]);

  const openCreate = () => {
    setDraft(createBlankNoteEntry(studioId, project.id));
    setIsNew(true);
    setError(null);
    setEditorOpen(true);
  };

  const openEdit = (note: StudioNoteEntry) => {
    setDraft({ ...note });
    setIsNew(false);
    setError(null);
    setEditorOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (saveLockRef.current) return;
    const cleanTitle = draft.title.trim();
    if (!cleanTitle) {
      setError('Укажите заголовок записи');
      return;
    }
    if (!draft.content.trim() && !(draft.url || '').trim()) {
      setError('Добавьте текст записи или ссылку');
      return;
    }
    saveLockRef.current = true;
    const nowIso = new Date().toISOString();
    onSaveNote(
      {
        ...draft,
        studioId,
        projectId: isNew ? project.id : draft.projectId,
        title: cleanTitle,
        content: draft.content.trim(),
        tag: draft.tag.trim(),
        url: (draft.url || '').trim() || undefined,
        date: draft.date || getTodayIso(),
        updatedAt: nowIso,
        createdAt: isNew ? nowIso : draft.createdAt || nowIso,
      },
      isNew
    );
    setEditorOpen(false);
    setError(null);
    window.setTimeout(() => {
      saveLockRef.current = false;
    }, 500);
  };

  const handleInsertSnippetAsProjectNote = (snippet: StudioNoteEntry) => {
    const nowIso = new Date().toISOString();
    const copy = createBlankNoteEntry(studioId, project.id);
    onSaveNote(
      {
        ...copy,
        title: snippet.title,
        content: snippet.content,
        category: snippet.category,
        tag: snippet.tag,
        url: snippet.url,
        date: getTodayIso(),
        createdAt: nowIso,
        updatedAt: nowIso,
      },
      true
    );
    setViewScope('project');
    onNotify(`Заготовка «${snippet.title}» добавлена в заметки проекта`);
  };

  return (
    <section className="bento-card space-y-4 p-4 sm:p-5">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#0D9488]">
            <StickyNote className="h-3.5 w-3.5" />
            <span>Записи и заготовки</span>
          </div>
          <h2 className="mt-0.5 text-base font-bold text-[#0F2936]">
            Заметки по проекту и заготовки студии
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-full border border-[#0EA5E9]/18 bg-[#F2FAFC] p-0.5">
            <button
              type="button"
              onClick={() => setViewScope('project')}
              className={`rounded-full px-3 py-1 text-[11px] font-semibold transition-all ${
                viewScope === 'project' ? 'btn-pulse' : 'text-[#4C6D7C]'
              }`}
            >
              По проекту ({projectNotes.length})
            </button>
            <button
              type="button"
              onClick={() => setViewScope('studio')}
              className={`rounded-full px-3 py-1 text-[11px] font-semibold transition-all ${
                viewScope === 'studio' ? 'btn-pulse' : 'text-[#4C6D7C]'
              }`}
            >
              Заготовки студии ({studioSnippets.length})
            </button>
          </div>

          {canEdit && (
            <button
              type="button"
              onClick={openCreate}
              className="btn-pulse inline-flex h-8 items-center gap-1 rounded-full px-3.5 text-xs font-semibold whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5" />
              Запись
            </button>
          )}
        </div>
      </div>

      {/* Add/Edit Note Form */}
      {editorOpen && (
        <form
          onSubmit={handleSubmit}
          className="space-y-3 rounded-2xl border border-[#0D9488]/25 bg-[#F6FBFD] p-3.5"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-[#0F2936]">
              {isNew ? 'Новая запись по проекту' : 'Редактировать запись'}
            </span>
            <button
              type="button"
              onClick={() => setEditorOpen(false)}
              className="flex h-7 w-7 items-center justify-center rounded-full border border-[#0EA5E9]/20 bg-white text-[#547585]"
              aria-label="Закрыть"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          {error && (
            <div className="flex items-center gap-1.5 text-xs font-medium text-[#E11D48]">
              <AlertCircle className="h-3.5 w-3.5 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            <input
              type="text"
              value={draft.title}
              onChange={(e) => {
                setDraft((p) => ({ ...p, title: e.target.value }));
                if (error) setError(null);
              }}
              placeholder="Заголовок *"
              className="h-9 rounded-xl border border-[#0EA5E9]/22 bg-white px-3 text-xs text-[#0F2936]"
            />
            <select
              value={draft.category}
              onChange={(e) =>
                setDraft((p) => ({ ...p, category: e.target.value as StudioNoteCategory }))
              }
              className="h-9 rounded-xl border border-[#0EA5E9]/22 bg-white px-2.5 text-xs text-[#0F2936]"
            >
              {STUDIO_NOTE_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            <input
              type="text"
              value={draft.tag}
              onChange={(e) => setDraft((p) => ({ ...p, tag: e.target.value }))}
              placeholder="Тег (например: согласование)"
              className="h-9 rounded-xl border border-[#0EA5E9]/22 bg-white px-3 text-xs text-[#0F2936]"
            />
          </div>

          <textarea
            rows={3}
            value={draft.content}
            onChange={(e) => {
              setDraft((p) => ({ ...p, content: e.target.value }));
              if (error) setError(null);
            }}
            placeholder="Текст заметки, договорённости или комментария..."
            className="w-full rounded-xl border border-[#0EA5E9]/22 bg-white px-3 py-2 text-xs text-[#0F2936]"
          />

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <input
              type="text"
              value={draft.url || ''}
              onChange={(e) => setDraft((p) => ({ ...p, url: e.target.value }))}
              placeholder="Ссылка (необязательно)"
              className="h-9 rounded-xl border border-[#0EA5E9]/22 bg-white px-3 text-xs text-[#0F2936]"
            />
            <input
              type="date"
              value={draft.date}
              onChange={(e) => setDraft((p) => ({ ...p, date: e.target.value }))}
              className="h-9 rounded-xl border border-[#0EA5E9]/22 bg-white px-3 font-mono text-xs text-[#0F2936]"
            />
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setEditorOpen(false)}
              className="h-8 rounded-full border border-[#0EA5E9]/20 bg-white px-3.5 text-xs text-[#4C6D7C]"
            >
              Отмена
            </button>
            <button
              type="submit"
              className="btn-pulse inline-flex h-8 items-center gap-1 rounded-full px-4 text-xs font-semibold"
            >
              <Check className="h-3.5 w-3.5" />
              Сохранить
            </button>
          </div>
        </form>
      )}

      {/* Search + Optional target stage picker for 1-click insert */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <div className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#7A9AA8]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Найти запись или заготовку..."
            className="h-8 w-full rounded-xl border border-[#0EA5E9]/18 bg-white pl-8 pr-3 text-xs text-[#0F2936]"
          />
        </div>
        {canEdit && (project.workStages || []).length > 0 && (
          <select
            value={targetStageId || project.workStages[0]?.id || ''}
            onChange={(e) => setTargetStageId(e.target.value)}
            aria-label="Этап для быстрой вставки текста"
            className="h-8 max-w-full rounded-xl border border-[#0EA5E9]/18 bg-[#F6FBFD] px-2.5 text-[11px] font-medium text-[#0F2936] sm:max-w-[230px]"
          >
            {project.workStages.map((ws) => (
              <option key={ws.id} value={ws.id}>
                Вставить в этап: {ws.title}
              </option>
            ))}
          </select>
        )}
      </div>

      {visibleNotes.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#B5DFE8] bg-[#F8FCFD] px-4 py-6 text-center text-xs text-[#547585]">
          {viewScope === 'project'
            ? 'По этому проекту ещё нет записей. Нажмите «Запись» или переключитесь на «Заготовки студии».'
            : 'Общих заготовок студии пока нет. Создайте их в разделе «Шаблоны и записи».'}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {visibleNotes.map((note) => (
            <div
              key={note.id}
              className="flex min-w-0 flex-col justify-between gap-2.5 rounded-2xl border border-[#0EA5E9]/16 bg-white p-3.5"
            >
              <div className="min-w-0 space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-1">
                  <div className="flex flex-wrap items-center gap-1">
                    <span className="rounded-full bg-[#F0FDFA] px-2 py-0.5 text-[10px] font-semibold text-[#0F766E]">
                      {note.category}
                    </span>
                    {note.tag && (
                      <span className="inline-flex items-center gap-0.5 rounded-full border border-[#0EA5E9]/18 px-2 py-0.5 text-[10px] text-[#4C6D7C]">
                        <Tag className="h-2.5 w-2.5" />
                        {note.tag}
                      </span>
                    )}
                  </div>
                  <span className="font-mono text-[10px] text-[#7A9AA8]">
                    {formatDate(note.date)}
                  </span>
                </div>
                <div className="text-xs font-bold text-[#0F2936] break-words">{note.title}</div>
                {note.content && (
                  <p className="whitespace-pre-line text-xs leading-relaxed text-[#3B5B6B] break-words">
                    {note.content}
                  </p>
                )}
                {note.url && (
                  <a
                    href={normalizeSafeUrl(note.url)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex max-w-full items-center gap-1 text-[11px] font-medium text-[#0284C7] hover:underline"
                  >
                    <Link2 className="h-3 w-3 shrink-0" />
                    <span className="truncate">{note.url}</span>
                    <ExternalLink className="h-2.5 w-2.5 shrink-0" />
                  </a>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-end gap-1.5 border-t border-[#0EA5E9]/10 pt-2">
                {canEdit && viewScope === 'studio' && (
                  <button
                    type="button"
                    onClick={() => handleInsertSnippetAsProjectNote(note)}
                    className="rounded-full border border-[#0D9488]/30 bg-[#F0FDFA] px-2.5 py-1 text-[10px] font-semibold text-[#0F766E] hover:bg-[#0D9488] hover:text-white"
                  >
                    В заметки проекта
                  </button>
                )}
                {canEdit && (project.workStages || []).length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      const stId = targetStageId || project.workStages[0]?.id;
                      if (!stId) return;
                      const snippetText = [note.content || note.title, note.url]
                        .filter(Boolean)
                        .join(' ');
                      onInsertIntoWorkStageNote(stId, snippetText);
                    }}
                    className="rounded-full border border-[#0284C7]/28 bg-[#F0F9FF] px-2.5 py-1 text-[10px] font-semibold text-[#0369A1] hover:bg-[#0284C7] hover:text-white"
                  >
                    В этап Ганта
                  </button>
                )}
                <button
                  type="button"
                  onClick={async () => {
                    const ok = await copyToClipboard(
                      [note.content, note.url].filter(Boolean).join('\n') || note.title
                    );
                    onNotify(ok ? 'Скопировано' : 'Ошибка копирования', ok ? 'default' : 'error');
                  }}
                  className="flex h-7 w-7 items-center justify-center rounded-full border border-[#0EA5E9]/18 bg-white text-[#547585] hover:text-[#0F2936]"
                  aria-label="Скопировать текст"
                  title="Скопировать"
                >
                  <Copy className="h-3 w-3" />
                </button>
                {canEdit && viewScope === 'project' && (
                  <>
                    <button
                      type="button"
                      onClick={() => openEdit(note)}
                      className="flex h-7 w-7 items-center justify-center rounded-full border border-[#0EA5E9]/18 bg-white text-[#547585] hover:text-[#0284C7]"
                      aria-label="Редактировать"
                    >
                      <Pencil className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteNote(note)}
                      className="flex h-7 w-7 items-center justify-center rounded-full border border-rose-200 bg-white text-[#E11D48] hover:bg-[#FFF1F2]"
                      aria-label="Удалить"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
};
