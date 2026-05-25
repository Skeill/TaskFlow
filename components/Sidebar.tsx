'use client';

import { gql, useMutation, useQuery } from '@apollo/client';
import { ChevronDown, ChevronRight, Folder, FolderOpen, Plus, Trash2 } from 'lucide-react';
import { DEMO_BOARD_COLUMNS, DEMO_BOARD_TITLE } from '@/lib/demoBoard';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';

const GET_BOARDS = gql`
  query GetBoards {
    boards {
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
          dueDate
          tags
          priority
          completed
          order
        }
      }
    }
  }
`;

const DELETE_BOARD = gql`
  mutation DeleteBoard($id: ID!) {
    deleteBoard(id: $id)
  }
`;

const CREATE_BOARD = gql`
  mutation CreateBoard($title: String!) {
    createBoard(title: $title) {
      id
      title
    }
  }
`;

const CREATE_COLUMN = gql`
  mutation CreateColumn($boardId: ID!, $title: String!) {
    createColumn(boardId: $boardId, title: $title) {
      id
      title
    }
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

interface Board {
	id: string;
	title: string;
	columns: Array<{
		id: string;
		title: string;
		order: number;
		tasks: Array<{
			id: string;
			title: string;
			description: string | null;
			dueDate: string | null;
			tags: string[];
			priority: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';
			completed: boolean;
			order: number;
		}>;
	}>;
}

export function Sidebar() {
	const router = useRouter();
	const pathname = usePathname();
	const currentBoardId = pathname?.startsWith('/board/') ? pathname.split('/')[2] : null;

	const { loading, error, data, refetch } = useQuery(GET_BOARDS);
	const [deleteBoard] = useMutation(DELETE_BOARD);
	const [createBoard] = useMutation(CREATE_BOARD);
	const [createColumn] = useMutation(CREATE_COLUMN);
	const [createTask] = useMutation(CREATE_TASK);
	const [isPreparingDemo, setIsPreparingDemo] = useState(false);
	const [boardContextMenu, setBoardContextMenu] = useState<{ x: number; y: number; board: Board } | null>(null);
	const [isStackModalOpen, setIsStackModalOpen] = useState(false);
	const [stackInfoText, setStackInfoText] = useState('');
	const [isStackInfoLoading, setIsStackInfoLoading] = useState(false);
	const [stackInfoError, setStackInfoError] = useState<string | null>(null);

	const [expandedBoards, setExpandedBoards] = useState<Record<string, boolean>>({});

	// Загрузка состояния раскрытых досок из localStorage
	useEffect(() => {
		const saved = localStorage.getItem('expandedBoards');
		if (saved) {
			try {
				setExpandedBoards(JSON.parse(saved));
			} catch (e) {
				console.error('Failed to parse expandedBoards', e);
			}
		}
	}, []);

	// Сохранение состояния раскрытых досок в localStorage
	useEffect(() => {
		localStorage.setItem('expandedBoards', JSON.stringify(expandedBoards));
	}, [expandedBoards]);

	// Обновление списка досок после создания новой
	useEffect(() => {
		const handleBoardCreated = () => {
			refetch();
		};
		window.addEventListener('boardCreated', handleBoardCreated);
		return () => window.removeEventListener('boardCreated', handleBoardCreated);
	}, [refetch]);

	useEffect(() => {
		const closeContextMenu = () => setBoardContextMenu(null);
		window.addEventListener('click', closeContextMenu);
		window.addEventListener('scroll', closeContextMenu);
		return () => {
			window.removeEventListener('click', closeContextMenu);
			window.removeEventListener('scroll', closeContextMenu);
		};
	}, []);

	const toggleBoard = (boardId: string) => {
		setExpandedBoards(prev => ({ ...prev, [boardId]: !prev[boardId] }));
	};

	const handleDeleteBoard = async (e: React.MouseEvent, boardId: string) => {
		e.stopPropagation();
		if (confirm('Удалить доску безвозвратно?')) {
			await deleteBoard({ variables: { id: boardId } });
			refetch();
			if (currentBoardId === boardId) {
				router.push('/');
			}
		}
	};

	const handleOpenCreateModal = () => {
		window.dispatchEvent(new CustomEvent('openCreateBoardModal'));
	};

	const handleStartTraining = async () => {
		if (isPreparingDemo) return;
		setIsPreparingDemo(true);
		try {
			const existingDemo = boards.find((board) => board.title === DEMO_BOARD_TITLE);
			if (existingDemo) {
				sessionStorage.setItem('tourAutostartBoardId', existingDemo.id);
				router.push(`/board/${existingDemo.id}?tour=demo&autostart=1`);
				return;
			}

			const boardResult = await createBoard({
				variables: { title: DEMO_BOARD_TITLE },
			});
			const boardId = boardResult.data?.createBoard?.id as string | undefined;
			if (!boardId) throw new Error('Failed to create demo board');

			for (const columnSeed of DEMO_BOARD_COLUMNS) {
				const columnResult = await createColumn({
					variables: { boardId, title: columnSeed.title },
				});
				const columnId = columnResult.data?.createColumn?.id as string | undefined;
				if (!columnId) continue;

				for (const taskSeed of columnSeed.tasks) {
					await createTask({
						variables: {
							columnId,
							title: taskSeed.title,
							description: taskSeed.description,
							dueDate: taskSeed.dueDate ?? null,
							tags: taskSeed.tags,
							priority: taskSeed.priority,
							completed: taskSeed.completed,
						},
					});
				}
			}

			window.dispatchEvent(new Event('boardCreated'));
			await refetch();
			sessionStorage.setItem('tourAutostartBoardId', boardId);
			router.push(`/board/${boardId}?tour=demo&autostart=1`);
		} catch (trainingError) {
			console.error(trainingError);
			alert('Не удалось запустить обучение. Попробуйте ещё раз.');
		} finally {
			setIsPreparingDemo(false);
		}
	};

	const handleExportBoardJson = (board: Board) => {
		const exportPayload = {
			title: board.title,
			columns: [...board.columns]
				.sort((a, b) => a.order - b.order)
				.map((column) => ({
					title: column.title,
					order: column.order,
					tasks: [...column.tasks]
						.sort((a, b) => a.order - b.order)
						.map((task) => ({
							title: task.title,
							description: task.description,
							dueDate: task.dueDate,
							tags: task.tags ?? [],
							priority: task.priority,
							completed: task.completed,
							order: task.order,
						})),
				})),
		};

		const content = JSON.stringify(exportPayload, null, 2);
		const blob = new Blob([content], { type: 'application/json;charset=utf-8' });
		const url = URL.createObjectURL(blob);
		const safeName = board.title
			.toLowerCase()
			.replace(/[^a-zа-яё0-9]+/gi, '-')
			.replace(/^-+|-+$/g, '');
		const filename = `${safeName || 'board'}.json`;
		const link = document.createElement('a');
		link.href = url;
		link.download = filename;
		document.body.appendChild(link);
		link.click();
		document.body.removeChild(link);
		URL.revokeObjectURL(url);
		setBoardContextMenu(null);
	};

	const handleOpenStackModal = async () => {
		setIsStackModalOpen(true);
		if (stackInfoText || isStackInfoLoading) return;

		setIsStackInfoLoading(true);
		setStackInfoError(null);
		try {
			const response = await fetch('/api/stack-info', { cache: 'no-store' });
			if (!response.ok) {
				throw new Error(`Request failed: ${response.status}`);
			}
			const text = await response.text();
			setStackInfoText(text);
		} catch (error) {
			console.error(error);
			setStackInfoError('Не удалось загрузить стек. Попробуйте ещё раз.');
		} finally {
			setIsStackInfoLoading(false);
		}
	};

	if (loading) return <div className="p-4 text-gray-500">Loading...</div>;
	if (error) return <div className="p-4 text-red-500">Error loading boards</div>;

	const boards: Board[] = data?.boards || [];

	return (
		<div className="h-full flex flex-col bg-gray-50 dark:bg-gray-900 border-r border-gray-200 dark:border-gray-700">
			<div className="p-4 border-b border-gray-200 dark:border-gray-700">
				<button
					onClick={handleOpenCreateModal}
					className="w-full flex items-center justify-center gap-2 bg-blue-500 hover:bg-blue-600 text-white px-3 py-2 rounded-lg transition"
				>
					<Plus size={16} />
					<span>Создать доску</span>
				</button>
			</div>
			<div className="flex-1 overflow-y-auto p-2">
				{boards.map(board => (
					<div key={board.id} className="mb-1 group">
						<div
							className={`flex items-center justify-between p-2 rounded-lg cursor-pointer hover:bg-gray-200 dark:hover:bg-gray-800 ${currentBoardId === board.id ? 'bg-blue-100 dark:bg-blue-900' : ''
								}`}
							onClick={() => router.push(`/board/${board.id}`)}
							onContextMenu={(event) => {
								event.preventDefault();
								setBoardContextMenu({ x: event.clientX, y: event.clientY, board });
							}}
						>
							<div className="flex items-center gap-1 flex-1">
								<button
									onClick={(e) => {
										e.stopPropagation();
										toggleBoard(board.id);
									}}
									className="p-1 hover:bg-gray-300 dark:hover:bg-gray-700 rounded"
								>
									{expandedBoards[board.id] ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
								</button>
								{expandedBoards[board.id] ? <FolderOpen size={16} className="text-yellow-500" /> : <Folder size={16} className="text-yellow-500" />}
								<span className="truncate text-sm font-medium">{board.title}</span>
							</div>
							<button
								onClick={(e) => handleDeleteBoard(e, board.id)}
								className="p-1 text-red-500 opacity-0 group-hover:opacity-100 hover:bg-gray-300 dark:hover:bg-gray-700 rounded transition-opacity"
							>
								<Trash2 size={14} />
							</button>
						</div>
						{expandedBoards[board.id] && (
							<div className="ml-6 mt-1 space-y-1">
								{board.columns.map(column => (
									<div
										key={column.id}
										className="pl-2 py-1 text-xs text-gray-600 dark:text-gray-400 flex justify-between items-center"
									>
										<span>{column.title}</span>
										<span className="text-gray-400">({column.tasks.length})</span>
									</div>
								))}
							</div>
						)}
					</div>
				))}
			</div>
			{boardContextMenu && (
				<div
					className="fixed z-50 min-w-56 rounded border border-gray-200 bg-white py-1 shadow-lg dark:border-gray-600 dark:bg-gray-800"
					style={{ top: boardContextMenu.y, left: boardContextMenu.x }}
				>
					<button
						type="button"
						onClick={() => handleExportBoardJson(boardContextMenu.board)}
						className="w-full px-3 py-2 text-left text-sm text-gray-700 hover:bg-gray-100 dark:text-gray-200 dark:hover:bg-gray-700"
					>
						Скачать доску
					</button>
				</div>
			)}
			<div className="p-3 pb-4 border-t border-gray-200 dark:border-gray-700 space-y-2">
				<button
					onClick={handleStartTraining}
					disabled={isPreparingDemo}
					className="w-full rounded-lg px-3 py-2 text-sm bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-70"
				>
					{isPreparingDemo ? 'Подготовка обучения...' : 'Обучение'}
				</button>
				<button
					data-tour="learn-stack-button"
					onClick={handleOpenStackModal}
					className="w-full rounded-lg px-3 py-2 text-sm bg-slate-700 text-white hover:bg-slate-800 dark:bg-slate-600 dark:hover:bg-slate-500"
				>
					Изучить стек
				</button>
			</div>
			{isStackModalOpen && (
				<div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
					<div className="w-full max-w-2xl max-h-[80vh] overflow-hidden rounded-xl bg-white dark:bg-gray-800 shadow-xl border border-gray-200 dark:border-gray-700">
						<div className="flex items-center justify-between border-b border-gray-200 dark:border-gray-700 px-4 py-3">
							<h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100">Стек проекта</h3>
							<button
								type="button"
								onClick={() => setIsStackModalOpen(false)}
								className="rounded px-2 py-1 text-sm text-gray-600 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-gray-700"
							>
								Закрыть
							</button>
						</div>
						<div className="p-4 overflow-auto max-h-[65vh]">
							{isStackInfoLoading && (
								<p className="text-sm text-gray-600 dark:text-gray-300">Загрузка...</p>
							)}
							{stackInfoError && (
								<p className="text-sm text-red-500">{stackInfoError}</p>
							)}
							{!isStackInfoLoading && !stackInfoError && (
								<pre className="whitespace-pre-wrap break-words text-sm text-gray-800 dark:text-gray-100 font-mono">
									{stackInfoText}
								</pre>
							)}
						</div>
					</div>
				</div>
			)}
		</div>
	);
}