'use client';

import { CreateBoardModal } from '@/components/CreateBoardModal';
import { gql, useMutation, useQuery } from '@apollo/client';
import { DEMO_BOARD_COLUMNS, DEMO_BOARD_TITLE } from '@/lib/demoBoard';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';

const GET_BOARDS = gql`
  query GetBoards {
    boards {
      id
      title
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

export default function Home() {
	const router = useRouter();
	const [isModalOpen, setIsModalOpen] = useState(false);
	const [isFirstRunModalOpen, setIsFirstRunModalOpen] = useState(false);
	const [isSeedingDemo, setIsSeedingDemo] = useState(false);
	const { loading, error, data, refetch } = useQuery(GET_BOARDS);
	const [deleteBoard] = useMutation(DELETE_BOARD);
	const [createBoard] = useMutation(CREATE_BOARD);
	const [createColumn] = useMutation(CREATE_COLUMN);
	const [createTask] = useMutation(CREATE_TASK);

	useEffect(() => {
		if (!loading && data?.boards?.length === 0) {
			setIsFirstRunModalOpen(true);
		}
	}, [loading, data]);

	if (loading) return <div className="p-8">Loading...</div>;
	if (error) return <div className="p-8 text-red-500">Error: {error.message}</div>;

	const handleDelete = async (id: string) => {
		if (confirm('Delete board permanently?')) {
			await deleteBoard({ variables: { id } });
			refetch();
		}
	};

	const handleCreateEmptyBoard = () => {
		setIsFirstRunModalOpen(false);
		setIsModalOpen(true);
	};

	const handleCreateDemoBoard = async () => {
		if (isSeedingDemo) return;
		setIsSeedingDemo(true);
		try {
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
			setIsFirstRunModalOpen(false);
			sessionStorage.setItem('tourAutostartBoardId', boardId);
			router.push(`/board/${boardId}?tour=demo&autostart=1`);
		} catch (seedError) {
			console.error(seedError);
			alert('Не удалось создать демо-доску. Попробуйте ещё раз.');
		} finally {
			setIsSeedingDemo(false);
		}
	};

	return (
		<div className="p-8">
			<h1 className="text-3xl font-bold mb-6">My Boards</h1>
			<div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
				{data?.boards.map((board: any) => (
					<div key={board.id} className="border rounded-lg p-4 shadow-sm relative group">
						<Link href={`/board/${board.id}`} className="block">
							<h2 className="text-xl font-semibold">{board.title}</h2>
						</Link>
						<button
							onClick={() => handleDelete(board.id)}
							className="absolute top-2 right-2 text-red-500 opacity-0 group-hover:opacity-100 transition"
						>
							✕
						</button>
					</div>
				))}
			</div>
			<button
				onClick={() => setIsModalOpen(true)}
				className="mt-6 bg-blue-500 text-white px-4 py-2 rounded hover:bg-blue-600"
			>
				Создать доску
			</button>
			<CreateBoardModal isOpen={isModalOpen} onClose={() => setIsModalOpen(false)} onCreated={() => refetch()} />
			{isFirstRunModalOpen && (
				<div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
					<div className="w-full max-w-xl rounded-xl bg-white dark:bg-gray-800 p-6 shadow-xl">
						<h2 className="text-xl font-bold mb-3">Добро пожаловать в TaskFlow</h2>
						<p className="text-gray-700 dark:text-gray-200 mb-6">
							У вас пока нет досок. Хотите создать пустой проект или посмотреть демо доску?
						</p>
						<div className="flex flex-col sm:flex-row gap-3 justify-end">
							<button
								type="button"
								onClick={handleCreateEmptyBoard}
								className="px-4 py-2 rounded border hover:bg-gray-100 dark:hover:bg-gray-700"
							>
								Создать новую доску
							</button>
							<button
								type="button"
								disabled={isSeedingDemo}
								onClick={handleCreateDemoBoard}
								className="px-4 py-2 rounded bg-blue-500 text-white hover:bg-blue-600 disabled:opacity-70"
							>
								{isSeedingDemo ? 'Создание демо...' : 'Посмотреть демо доску'}
							</button>
						</div>
					</div>
				</div>
			)}
		</div>
	);
}