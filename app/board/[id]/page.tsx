'use client';

import { CreateColumnModal } from '@/components/CreateColumnModal';
import { CreateTaskModal } from '@/components/CreateTaskModal';
import { gql, useApolloClient, useMutation, useQuery } from '@apollo/client';
import {
	DndContext,
	DragEndEvent,
	DragOverlay,
	PointerSensor,
	closestCenter,
	useSensor,
	useSensors,
} from '@dnd-kit/core';
import {
	SortableContext,
	horizontalListSortingStrategy,
	useSortable,
	verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { useParams, useSearchParams } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { driver } from 'driver.js';
import 'driver.js/dist/driver.css';

// Типы
interface Task {
	id: string;
	title: string;
	description: string | null;
	order: number;
	dueDate: string | null;
	tags: string[];
	priority: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';
	columnId: string;
	completed: boolean;
}

interface Column {
	id: string;
	title: string;
	order: number;
	tasks: Task[];
}

interface Board {
	id: string;
	title: string;
	columns: Column[];
}

function normalizeTag(tag: string): string {
	const cleaned = tag.trim().toLowerCase();
	if (!cleaned) return '';
	return cleaned.startsWith('#') ? cleaned : `#${cleaned}`;
}

function parseTagQuery(value: string): string[] {
	return value
		.split(/\s+/)
		.map(normalizeTag)
		.filter(Boolean);
}

function getNormalizedTaskTags(tags: string[]): string[] {
	return tags
		.flatMap((tag) => tag.split(/[\s,]+/))
		.map(normalizeTag)
		.filter(Boolean);
}

function getCurrentTagToken(value: string): string {
	const trimmedRight = value.replace(/\s+$/, '');
	const lastToken = trimmedRight.split(/\s+/).pop() || '';
	return normalizeTag(lastToken);
}

const GET_BOARD = gql`
  query GetBoard($id: ID!) {
    board(id: $id) {
      id
      title
      columns {
        id
        title
        order
        tasks {
          id
          title
          description
          order
          dueDate
          tags
          priority
          columnId
          completed
        }
      }
    }
  }
`;

const UPDATE_TASK = gql`
  mutation UpdateTask($id: ID!, $order: Int, $columnId: ID, $completed: Boolean) {
    updateTask(id: $id, order: $order, columnId: $columnId, completed: $completed) {
      id
      order
      columnId
      completed
    }
  }
`;

const UPDATE_COLUMN = gql`
  mutation UpdateColumn($id: ID!, $order: Int) {
    updateColumn(id: $id, order: $order) {
      id
      order
    }
  }
`;

const DELETE_COLUMN = gql`
  mutation DeleteColumn($id: ID!) {
    deleteColumn(id: $id)
  }
`;

const DELETE_TASK = gql`
  mutation DeleteTask($id: ID!) {
    deleteTask(id: $id)
  }
`;

const CREATE_TASK = gql`
  mutation CreateTask(
    $columnId: ID!
    $title: String!
    $description: String
    $dueDate: String
    $tags: [String!]
    $priority: String
    $completed: Boolean
  ) {
    createTask(
      columnId: $columnId
      title: $title
      description: $description
      dueDate: $dueDate
      tags: $tags
      priority: $priority
      completed: $completed
    ) {
      id
    }
  }
`;

// Компонент сортируемой колонки
function SortableColumn({
	column,
	children,
	onDelete,
	onContextMenu,
}: {
	column: Column;
	children: React.ReactNode;
	onDelete: (id: string) => void;
	onContextMenu?: (event: React.MouseEvent, column: Column) => void;
}) {
	const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
		id: column.id,
		data: { type: 'column', column },
	});

	const style = {
		transform: CSS.Transform.toString(transform),
		transition,
		opacity: isDragging ? 0.5 : 1,
	};

	const completedCount = column.tasks.filter(t => t.completed).length;
	const progressPercent = column.tasks.length === 0 ? 0 : (completedCount / column.tasks.length) * 100;

	return (
		<div
			ref={setNodeRef}
			style={style}
			className="bg-gray-100 dark:bg-gray-800 rounded-lg p-4 min-w-[280px] w-72"
			onContextMenu={(event) => onContextMenu?.(event, column)}
		>
			<div className="flex justify-between items-center mb-3">
				<h3 {...attributes} {...listeners} className="font-semibold text-lg cursor-grab">
					{column.title}
				</h3>
				<button onClick={() => onDelete(column.id)} className="text-red-500 hover:text-red-700">
					✕
				</button>
			</div>
			{column.tasks.length > 0 && (
				<div className="h-1 w-full bg-gray-200 dark:bg-gray-700 rounded-full mt-1 mb-2">
					<div className="h-full bg-green-500 rounded-full" style={{ width: `${progressPercent}%` }} />
				</div>
			)}
			{children}
		</div>
	);
}

// Компонент сортируемой задачи
function SortableTask({
	task,
	onEdit,
	onToggleCompleted,
	onContextMenu,
	rootTourId,
	dragHandleTourId,
}: {
	task: Task;
	onEdit: (task: Task) => void;
	onToggleCompleted: (task: Task, completed: boolean) => void;
	onContextMenu: (event: React.MouseEvent, task: Task) => void;
	rootTourId?: string;
	dragHandleTourId?: string;
}) {
	const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
		id: task.id,
		data: { type: 'task', task },
	});
	const [isDescriptionOpen, setIsDescriptionOpen] = useState(false);

	const style = {
		transform: CSS.Transform.toString(transform),
		transition,
		opacity: isDragging ? 0.5 : 1,
	};

	// Безопасное форматирование даты
	let formattedDueDate = null;
	if (task.dueDate) {
		const date = new Date(task.dueDate);
		if (!isNaN(date.getTime())) {
			formattedDueDate = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'short' }).format(date);
		}
	}
	const priorityColorClass: Record<Task['priority'], string> = {
		CRITICAL: 'bg-red-500',
		HIGH: 'bg-orange-500',
		MEDIUM: 'bg-yellow-400',
		LOW: 'bg-white border border-gray-300 dark:bg-gray-200 dark:border-gray-400',
	};

	return (
		<div
			ref={setNodeRef}
			style={style}
			{...attributes}
			data-tour={rootTourId}
			className={`bg-white dark:bg-gray-700 p-3 rounded shadow-sm relative group overflow-hidden ${task.completed ? 'opacity-70' : ''}`}
			onDoubleClick={() => onEdit(task)}
			onContextMenu={(event) => onContextMenu(event, task)}
		>
			<div className={`absolute left-0 top-0 h-full w-1 ${priorityColorClass[task.priority || 'MEDIUM']}`} />
			<div className="absolute top-2 right-2">
				<label className="relative inline-flex items-center justify-center cursor-pointer">
					<input
						type="checkbox"
						checked={task.completed}
						onChange={(e) => {
							e.stopPropagation();
							onToggleCompleted(task, e.target.checked);
						}}
						onClick={(e) => e.stopPropagation()}
						onMouseDown={(e) => e.stopPropagation()}
						className="peer sr-only"
					/>
					<span className="h-5 w-5 rounded-md border border-gray-300 dark:border-gray-500 bg-gray-100 dark:bg-gray-600 transition-colors peer-checked:bg-emerald-50 dark:peer-checked:bg-emerald-900/30 peer-checked:border-emerald-500" />
					<svg
						viewBox="0 0 24 24"
						className="pointer-events-none absolute h-3.5 w-3.5 text-emerald-500 opacity-0 transition-opacity peer-checked:opacity-100"
						fill="none"
						stroke="currentColor"
						strokeWidth="3"
						strokeLinecap="round"
						strokeLinejoin="round"
						aria-hidden="true"
					>
						<polyline points="20 6 9 17 4 12" />
					</svg>
				</label>
			</div>
			<div className="flex items-start gap-2">
				<div
					{...listeners}
					data-tour={dragHandleTourId}
					className="cursor-grab text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 mt-0.5"
				>
					⋮⋮
				</div>
				<div className="flex-1 pr-6">
					<p className={`font-medium ${task.completed ? 'line-through opacity-80' : ''}`}>{task.title}</p>
					{task.description && (
						<div className="mt-1">
							<button
								type="button"
								onClick={(e) => {
									e.stopPropagation();
									setIsDescriptionOpen((prev) => !prev);
								}}
								onMouseDown={(e) => e.stopPropagation()}
								className="text-xs text-blue-500 hover:text-blue-600"
							>
								{isDescriptionOpen ? 'Скрыть описание' : 'Показать описание'}
							</button>
							{isDescriptionOpen && (
								<p className="text-sm text-gray-600 dark:text-gray-300 mt-1">{task.description}</p>
							)}
						</div>
					)}
					{formattedDueDate && (
						<p className="text-xs text-gray-500 mt-1">
							📅 {formattedDueDate}
						</p>
					)}
					{task.tags && task.tags.length > 0 && (
						<div className="flex gap-1 mt-2">
							{task.tags.map(tag => (
								<span key={tag} className="text-xs bg-gray-200 dark:bg-gray-600 px-2 py-1 rounded">
									{tag}
								</span>
							))}
						</div>
					)}
				</div>
			</div>
		</div>
	);
}

export default function BoardPage() {
	const params = useParams();
	const searchParams = useSearchParams();
	const { id } = params;
	const currentBoardId = Array.isArray(id) ? id[0] : id;

	const client = useApolloClient();

	const { loading, error, data, refetch } = useQuery(GET_BOARD, {
		variables: { id },
	});

	const [updateTask] = useMutation(UPDATE_TASK);
	const [updateColumn] = useMutation(UPDATE_COLUMN);
	const [deleteColumn] = useMutation(DELETE_COLUMN);
	const [deleteTask] = useMutation(DELETE_TASK);
	const [createTask] = useMutation(CREATE_TASK);

	const [isColumnModalOpen, setIsColumnModalOpen] = useState(false);
	const [isTaskModalOpen, setIsTaskModalOpen] = useState(false);
	const [selectedColumnId, setSelectedColumnId] = useState<string | null>(null);
	const [editingTask, setEditingTask] = useState<Task | null>(null);
	const [activeTask, setActiveTask] = useState<Task | null>(null);
	const [activeColumn, setActiveColumn] = useState<Column | null>(null);
	const [tagQuery, setTagQuery] = useState('');
	const [isSuggestionsOpen, setIsSuggestionsOpen] = useState(false);
	const [contextMenu, setContextMenu] = useState<{ x: number; y: number; task: Task } | null>(null);
	const [columnContextMenu, setColumnContextMenu] = useState<{ x: number; y: number; column: Column } | null>(null);
	const [hasStartedTour, setHasStartedTour] = useState(false);
	const [overColumnId, setOverColumnId] = useState<string | null>(null);

	const isUpdatingRef = useRef(false);

	const sensors = useSensors(useSensor(PointerSensor));

	const board: Board | null = data?.board ?? null;
	const searchedTags = parseTagQuery(tagQuery);
	const allBoardTags = Array.from(
		new Set(
			(board?.columns ?? []).flatMap((column) =>
				column.tasks.flatMap((task) => getNormalizedTaskTags(task.tags))
			)
		)
	).sort();
	const currentTagToken = getCurrentTagToken(tagQuery);
	const tagSuggestions = currentTagToken
		? allBoardTags
				.filter((tag) => tag.startsWith(currentTagToken))
				.filter((tag) => !searchedTags.includes(tag))
				.slice(0, 8)
		: [];
	const columns = searchedTags.length === 0
		? (board?.columns ?? [])
		: (board?.columns ?? []).map((column) => ({
				...column,
				tasks: column.tasks.filter((task) => {
					const taskTags = getNormalizedTaskTags(task.tags);
					return searchedTags.some((searchTag) =>
						taskTags.some((taskTag) => taskTag.startsWith(searchTag))
					);
				}),
			}));

	const handleDeleteColumn = async (columnId: string) => {
		if (confirm('Delete column and all its tasks?')) {
			await deleteColumn({ variables: { id: columnId } });
			await refetch({ fetchPolicy: 'network-only' });
			client.cache.evict({ fieldName: 'board' });
			client.cache.gc();
		}
	};

	const handleDeleteTask = async (taskId: string) => {
		if (confirm('Delete task?')) {
			await deleteTask({ variables: { id: taskId } });
			await refetch({ fetchPolicy: 'network-only' });
			client.cache.evict({ fieldName: 'board' });
			client.cache.gc();
		}
	};

	const handleEditTask = (task: Task) => {
		setEditingTask(task);
		setSelectedColumnId(task.columnId);
		setIsTaskModalOpen(true);
	};

	const handleDuplicateTask = async (task: Task) => {
		await createTask({
			variables: {
				columnId: task.columnId,
				title: `${task.title} (копия)`,
				description: task.description,
				dueDate: task.dueDate,
				tags: task.tags,
				priority: task.priority,
				completed: false,
			},
		});
		await refetch({ fetchPolicy: 'network-only' });
	};

	const handleToggleCompleted = async (task: Task, completed: boolean) => {
		await updateTask({
			variables: { id: task.id, completed },
		});
		await refetch({ fetchPolicy: 'network-only' });
	};

	const handleTaskContextMenu = (event: React.MouseEvent, task: Task) => {
		event.preventDefault();
		setContextMenu({ x: event.clientX, y: event.clientY, task });
	};

	const handleColumnContextMenu = (event: React.MouseEvent, column: Column) => {
		event.preventDefault();
		setColumnContextMenu({ x: event.clientX, y: event.clientY, column });
	};

	const handleRenameColumn = async (column: Column) => {
		setColumnContextMenu(null);
		const nextTitle = prompt('Новое название столбца:', column.title);
		if (!nextTitle) return;
		const normalizedTitle = nextTitle.trim();
		if (!normalizedTitle || normalizedTitle === column.title) return;
		await updateColumn({
			variables: { id: column.id, title: normalizedTitle },
		});
		await refetch({ fetchPolicy: 'network-only' });
	};

	useEffect(() => {
		const closeMenu = () => {
			setContextMenu(null);
			setColumnContextMenu(null);
		};
		window.addEventListener('click', closeMenu);
		window.addEventListener('scroll', closeMenu);
		return () => {
			window.removeEventListener('click', closeMenu);
			window.removeEventListener('scroll', closeMenu);
		};
	}, []);

	useEffect(() => {
		const shouldStartTour = searchParams.get('tour') === 'demo';
		const shouldForceTourStart = searchParams.get('autostart') === '1';
		if (!shouldStartTour || hasStartedTour || loading || !board) return;
		if (!shouldForceTourStart) return;
		const autostartBoardId = sessionStorage.getItem('tourAutostartBoardId');
		if (!currentBoardId || autostartBoardId !== currentBoardId) return;
		sessionStorage.removeItem('tourAutostartBoardId');
		window.history.replaceState(null, '', `/board/${currentBoardId}`);

		const startTourIfNeeded = async () => {
			const tour = driver({
				showProgress: true,
				nextBtnText: 'Далее',
				prevBtnText: 'Назад',
				doneBtnText: 'Готово',
				steps: [
					{
						element: '[data-tour="boards-si"]',
						popover: {
							title: 'Обучение',
							description: 'Привет, сейчас я коротко расскажу про работу с досками и их элементами.',
							side: 'right', // подсказка появится справа от панели
							align: 'start'
						}
					},
					{
						element: '[data-tour="boards-sidebar"]',
						popover: {
							title: 'Все доски и этапы',
							description: 'Здесь показаны все ваши доски и этапы (столбцы), а так же кол-во задач.',
							side: 'right', // подсказка появится справа от панели
							align: 'start'
						}
					},
					{
						element: '[data-tour="board-title"]',
						popover: {
							title: 'Это демо-доска',
							description: 'Вы можете переименовывать, дополнять и удалять задачи как угодно.',
						},
					},
					{
						element: '[data-tour="board-first-task"]',
						popover: {
							title: 'Задача',
							description: 'Все данные о задаче можно изменить, нажав на неё двойным кликом или ПКМ и редактировать. Цвет слева задачи указывает на её приоритет. Так же можно развернуть описание задачи, увидеть дедлайн и теги (если указаны) ',
						},
					},
					{
						element: '[data-tour="board-first-task-drag_and_drop"]',
						popover: {
							title: 'Перемещение задач',
							description: 'Удерживая задачу за кнопку "⋮⋮", можно перемещать её в другие колонки или менять местами с другими задачами в колонке',
						},
					},
					{
						element: '[data-tour="tag-search"]',
						popover: {
							title: 'Поиск по тегам',
							description: 'Начните вводить тег, чтобы быстро фильтровать задачи.',
						},
					},
					{
						element: '[data-tour="add-task"]',
						popover: {
							title: 'Добавить задачу',
							description: 'Создавайте новые задачи в текущей колонке.',
						},
					},
					{
						element: '[data-tour="learn-stack-button"]',
						popover: {
							title: 'Изучить стек',
							description: 'Здесь можно поподробнее узнать, какие технологии использовались для создания TaskFlow.',
							side: 'right',
							align: 'start',
						},
					},
				],
			});

			setHasStartedTour(true);
			setTimeout(() => tour.drive(), 350);
		};

		void startTourIfNeeded();
	}, [searchParams, hasStartedTour, loading, board, client, currentBoardId]);

	if (loading) return <div className="p-8">Loading board...</div>;
	if (error) return <div className="p-8 text-red-500">Error: {error.message}</div>;
	if (!board) return <div className="p-8">Board not found</div>;

	const applyTagSuggestion = (suggestedTag: string) => {
		const withoutTrailingSpaces = tagQuery.replace(/\s+$/, '');
		const parts = withoutTrailingSpaces ? withoutTrailingSpaces.split(/\s+/) : [];
		if (parts.length === 0) {
			setTagQuery(`${suggestedTag} `);
			setIsSuggestionsOpen(false);
			return;
		}

		const lastRawToken = parts[parts.length - 1];
		const normalizedLastToken = normalizeTag(lastRawToken);
		const updatedParts =
			normalizedLastToken && suggestedTag.startsWith(normalizedLastToken)
				? [...parts.slice(0, -1), suggestedTag]
				: [...parts, suggestedTag];
		setTagQuery(`${updatedParts.join(' ')} `);
		setIsSuggestionsOpen(false);
	};

	const handleDragEnd = async (event: DragEndEvent) => {
		if (isUpdatingRef.current) return;
		isUpdatingRef.current = true;

		try {
			const { active, over } = event;
			if (!over) return;

			const activeData = active.data.current as { type: string; task?: Task; column?: Column };
			const overData = over.data.current as { type: string; task?: Task; column?: Column };

			if (activeData?.type === 'task' && activeData.task) {
				const activeTaskObj = activeData.task;

				if (overData?.type === 'task' && overData.task) {
					const overTask = overData.task;
					if (activeTaskObj.columnId === overTask.columnId) {
						const column = board.columns.find(c => c.id === activeTaskObj.columnId);
						if (!column) return;
						const tasks = column.tasks;
						const oldIndex = tasks.findIndex(t => t.id === activeTaskObj.id);
						const newIndex = tasks.findIndex(t => t.id === overTask.id);
						if (oldIndex === -1 || newIndex === -1) return;

						const tasksCopy = [...tasks];
						const [moved] = tasksCopy.splice(oldIndex, 1);
						tasksCopy.splice(newIndex, 0, moved);

						const updatePromises = tasksCopy.map((task, idx) =>
							updateTask({ variables: { id: task.id, order: idx } })
						);
						await Promise.all(updatePromises);
						await refetch({ fetchPolicy: 'network-only' });
					} else {
						const newColumnId = overTask.columnId;
						const targetColumn = board.columns.find(c => c.id === newColumnId);
						if (!targetColumn) return;
						const newOrderInTarget = targetColumn.tasks.length;

						await updateTask({
							variables: { id: activeTaskObj.id, columnId: newColumnId, order: newOrderInTarget },
						});

						const sourceTasks = board.columns.find(c => c.id === activeTaskObj.columnId)?.tasks.filter(t => t.id !== activeTaskObj.id);
						if (sourceTasks) {
							const updatePromises = sourceTasks.map((task, idx) =>
								updateTask({ variables: { id: task.id, order: idx } })
							);
							await Promise.all(updatePromises);
						}
						await refetch({ fetchPolicy: 'network-only' });
					}
				} else if (overData?.type === 'column' && overData.column) {
					const newColumnId = overData.column.id;
					const targetColumn = board.columns.find(c => c.id === newColumnId);
					if (!targetColumn) return;
					const newOrderInTarget = targetColumn.tasks.length;

					await updateTask({
						variables: { id: activeTaskObj.id, columnId: newColumnId, order: newOrderInTarget },
					});

					const sourceTasks = board.columns.find(c => c.id === activeTaskObj.columnId)?.tasks.filter(t => t.id !== activeTaskObj.id);
					if (sourceTasks) {
						const updatePromises = sourceTasks.map((task, idx) =>
							updateTask({ variables: { id: task.id, order: idx } })
						);
						await Promise.all(updatePromises);
					}
					await refetch({ fetchPolicy: 'network-only' });
				}
			}

			if (activeData?.type === 'column' && activeData.column) {
				const activeColumnObj = activeData.column;
				let targetColumnId: string | null = null;

				if (overData?.type === 'column' && overData.column) {
					targetColumnId = overData.column.id;
				} else if (overData?.type === 'task' && overData.task) {
					// Когда колонку бросают на карточку задачи, считаем это дропом в колонку этой задачи.
					targetColumnId = overData.task.columnId;
				}

				if (!targetColumnId) return;

				const oldIndex = columns.findIndex(c => c.id === activeColumnObj.id);
				const newIndex = columns.findIndex(c => c.id === targetColumnId);
				if (oldIndex === -1 || newIndex === -1 || oldIndex === newIndex) return;

				const columnsCopy = [...columns];
				const [moved] = columnsCopy.splice(oldIndex, 1);
				columnsCopy.splice(newIndex, 0, moved);

				const updatePromises = columnsCopy.map((col, idx) =>
					updateColumn({ variables: { id: col.id, order: idx } })
				);
				await Promise.all(updatePromises);
				await refetch({ fetchPolicy: 'network-only' });
			}
		} finally {
			setActiveTask(null);
			setActiveColumn(null);
			isUpdatingRef.current = false;
		}
	};

	return (
		<DndContext
			sensors={sensors}
			collisionDetection={closestCenter}
			onDragStart={(event) => {
				const activeData = event.active.data.current as { type: string; task?: Task; column?: Column };
				if (activeData?.type === 'task' && activeData.task) setActiveTask(activeData.task);
				if (activeData?.type === 'column' && activeData.column) {
					setActiveColumn(activeData.column);
					setOverColumnId(activeData.column.id);
				}
			}}
			onDragOver={(event) => {
				const activeData = event.active.data.current as { type: string; task?: Task; column?: Column };
				if (activeData?.type !== 'column') return;
				const overData = event.over?.data.current as { type?: string; task?: Task; column?: Column } | undefined;
				if (!overData) {
					setOverColumnId(null);
					return;
				}
				if (overData.type === 'column' && overData.column) {
					setOverColumnId(overData.column.id);
					return;
				}
				if (overData.type === 'task' && overData.task) {
					setOverColumnId(overData.task.columnId);
					return;
				}
				setOverColumnId(null);
			}}
			onDragEnd={handleDragEnd}
			onDragCancel={() => {
				setActiveTask(null);
				setActiveColumn(null);
				setOverColumnId(null);
			}}
		>
			<div className="p-6">
				<div className="mb-4 flex items-center justify-between gap-4">
					<h1 data-tour="board-title" className="text-3xl font-bold">{board.title}</h1>
					<div className="flex items-center gap-2 w-full max-w-md">
						<div data-tour="tag-search" className="relative w-full">
							<input
								type="text"
								value={tagQuery}
								onChange={(e) => {
									setTagQuery(e.target.value);
									setIsSuggestionsOpen(true);
								}}
								onFocus={() => setIsSuggestionsOpen(true)}
								onBlur={() => {
									setTimeout(() => setIsSuggestionsOpen(false), 120);
								}}
								onKeyDown={(e) => {
									if (e.key === 'Enter' && tagSuggestions.length > 0) {
										e.preventDefault();
										applyTagSuggestion(tagSuggestions[0]);
									}
								}}
								placeholder="Поиск по тегам: #frontend #bug"
								className="w-full border rounded p-2 text-sm dark:bg-gray-700 dark:border-gray-600"
							/>
							{isSuggestionsOpen && tagSuggestions.length > 0 && (
								<div className="absolute z-20 mt-1 w-full rounded border bg-white dark:bg-gray-800 dark:border-gray-600 shadow">
									{tagSuggestions.map((suggestion) => (
										<button
											key={suggestion}
											type="button"
											onMouseDown={(e) => e.preventDefault()}
											onClick={() => applyTagSuggestion(suggestion)}
											className="block w-full text-left px-3 py-2 text-sm hover:bg-gray-100 dark:hover:bg-gray-700"
										>
											{suggestion}
										</button>
									))}
								</div>
							)}
						</div>
						<button
							type="button"
							onClick={() => setTagQuery('')}
							className="px-3 py-2 text-sm border rounded hover:bg-gray-100 dark:hover:bg-gray-700"
						>
							Сбросить
						</button>
					</div>
				</div>
				<div className="flex gap-4 overflow-x-auto pb-4">
					<SortableContext items={columns.map(c => c.id)} strategy={horizontalListSortingStrategy}>
						{columns.map((column, columnIndex) => (
							<div
								key={column.id}
								className={`rounded-lg transition-shadow ${activeColumn && overColumnId === column.id && activeColumn.id !== column.id ? 'ring-2 ring-blue-500 ring-offset-2 ring-offset-white dark:ring-offset-gray-950' : ''}`}
							>
								<SortableColumn
									column={column}
									onDelete={handleDeleteColumn}
									onContextMenu={handleColumnContextMenu}
								>
									<SortableContext items={column.tasks.map(t => t.id)} strategy={verticalListSortingStrategy}>
										<div data-tour={columnIndex === 0 ? 'first-column' : undefined} className="space-y-2">
										{column.tasks.map((task, taskIndex) => (
											<SortableTask
												key={task.id}
												task={task}
												onEdit={handleEditTask}
												onToggleCompleted={handleToggleCompleted}
												onContextMenu={handleTaskContextMenu}
												rootTourId={columnIndex === 0 && taskIndex === 0 ? 'board-first-task' : undefined}
												dragHandleTourId={columnIndex === 0 && taskIndex === 0 ? 'board-first-task-drag_and_drop' : undefined}
											/>
										))}
										</div>
									</SortableContext>
									<button
										data-tour={columnIndex === 0 ? 'add-task' : undefined}
										onClick={() => {
											setSelectedColumnId(column.id);
											setEditingTask(null);
											setIsTaskModalOpen(true);
										}}
										className="mt-3 text-blue-500 text-sm"
									>
										+ Add task
									</button>
								</SortableColumn>
							</div>
						))}
					</SortableContext>
					<button
						onClick={() => setIsColumnModalOpen(true)}
						className="bg-gray-200 dark:bg-gray-700 rounded-lg p-4 min-w-[280px] w-72 h-32 flex items-center justify-center text-gray-600 dark:text-gray-300 hover:bg-gray-300 dark:hover:bg-gray-600"
					>
						+ Add column
					</button>
				</div>
			</div>

			<DragOverlay>
				{activeTask && (
					<div className="bg-white dark:bg-gray-700 p-3 rounded shadow-lg border-2 border-blue-500 cursor-grabbing">
						<p className="font-medium">{activeTask.title}</p>
						{activeTask.description && <p className="text-sm text-gray-600 dark:text-gray-300 mt-1">{activeTask.description}</p>}
					</div>
				)}
				{activeColumn && (
					<div className="bg-gray-100 dark:bg-gray-800 rounded-lg p-4 w-72 shadow-lg border-2 border-blue-500 cursor-grabbing">
						<h3 className="font-semibold text-lg">{activeColumn.title}</h3>
					</div>
				)}
			</DragOverlay>
			{contextMenu && (
				<div
					className="fixed z-50 min-w-48 rounded border bg-white dark:bg-gray-800 dark:border-gray-600 shadow-lg py-1"
					style={{ top: contextMenu.y, left: contextMenu.x }}
				>
					<button
						type="button"
						onClick={() => {
							handleEditTask(contextMenu.task);
							setContextMenu(null);
						}}
						className="w-full px-3 py-2 text-left text-sm hover:bg-gray-100 dark:hover:bg-gray-700"
					>
						✏️ Редактировать
					</button>
					<button
						type="button"
						onClick={async () => {
							await handleDuplicateTask(contextMenu.task);
							setContextMenu(null);
						}}
						className="w-full px-3 py-2 text-left text-sm hover:bg-gray-100 dark:hover:bg-gray-700"
					>
						📋 Дублировать
					</button>
					<button
						type="button"
						onClick={async () => {
							await handleDeleteTask(contextMenu.task.id);
							setContextMenu(null);
						}}
						className="w-full px-3 py-2 text-left text-sm text-red-500 hover:bg-gray-100 dark:hover:bg-gray-700"
					>
						🗑️ Удалить
					</button>
				</div>
			)}
			{columnContextMenu && (
				<div
					className="fixed z-50 min-w-48 rounded border bg-white dark:bg-gray-800 dark:border-gray-600 shadow-lg py-1"
					style={{ top: columnContextMenu.y, left: columnContextMenu.x }}
				>
					<button
						type="button"
						onClick={async () => {
							await handleRenameColumn(columnContextMenu.column);
						}}
						className="w-full px-3 py-2 text-left text-sm hover:bg-gray-100 dark:hover:bg-gray-700"
					>
						✏️ Переименовать столбец
					</button>
				</div>
			)}

			<CreateColumnModal
				isOpen={isColumnModalOpen}
				onClose={() => setIsColumnModalOpen(false)}
				boardId={board.id}
				onCreated={() => refetch({ fetchPolicy: 'network-only' })}
			/>

			<CreateTaskModal
				isOpen={isTaskModalOpen}
				onClose={() => {
					setIsTaskModalOpen(false);
					setSelectedColumnId(null);
					setEditingTask(null);
				}}
				columnId={selectedColumnId!}
				task={editingTask || undefined}
				onCreated={() => refetch({ fetchPolicy: 'network-only' })}
			/>
		</DndContext>
	);
}