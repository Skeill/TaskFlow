'use client';

import { gql, useMutation } from '@apollo/client';
import { zodResolver } from '@hookform/resolvers/zod';
import { ChangeEvent, useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';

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

const schema = z.object({
	title: z.string().optional(),
	importJson: z.string().optional(),
});

type FormData = z.infer<typeof schema>;

interface ImportTask {
	title: string;
	description?: string | null;
	dueDate?: string | null;
	tags?: string[];
	priority?: string;
	completed?: boolean;
}

interface ImportColumn {
	title: string;
	tasks?: ImportTask[];
}

interface ImportBoardPayload {
	title?: string;
	columns?: ImportColumn[];
}

export function CreateBoardModal({
	isOpen,
	onClose,
	onCreated,
}: {
	isOpen: boolean;
	onClose: () => void;
	onCreated?: () => void;
}) {
	const [createBoard] = useMutation(CREATE_BOARD);
	const [createColumn] = useMutation(CREATE_COLUMN);
	const [createTask] = useMutation(CREATE_TASK);
	const [isSubmitting, setIsSubmitting] = useState(false);
	const {
		register,
		handleSubmit,
		formState: { errors },
		reset,
		setValue,
		setError,
		clearErrors,
	} = useForm<FormData>({
		resolver: zodResolver(schema),
		defaultValues: {
			title: '',
			importJson: '',
		},
	});

	const parseImportPayload = (rawValue: string | undefined): ImportBoardPayload | null => {
		const trimmed = rawValue?.trim() || '';
		if (!trimmed) return null;
		const parsed = JSON.parse(trimmed) as ImportBoardPayload;
		if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
			throw new Error('JSON должен быть объектом.');
		}
		return parsed;
	};

	const normalizeTags = (tags: unknown): string[] => {
		if (!Array.isArray(tags)) return [];
		return tags.filter((tag): tag is string => typeof tag === 'string' && tag.trim().length > 0);
	};

	const handleJsonFileSelect = async (event: ChangeEvent<HTMLInputElement>) => {
		const file = event.target.files?.[0];
		if (!file) return;
		try {
			const text = await file.text();
			setValue('importJson', text, { shouldDirty: true });
			clearErrors('importJson');
		} catch {
			setError('importJson', { type: 'manual', message: 'Не удалось прочитать файл JSON.' });
		}
		event.target.value = '';
	};

	const onSubmit = async (data: FormData) => {
		if (isSubmitting) return;
		setIsSubmitting(true);
		try {
			let importPayload: ImportBoardPayload | null = null;
			try {
				importPayload = parseImportPayload(data.importJson);
			} catch (jsonError) {
				setError('importJson', {
					type: 'manual',
					message: jsonError instanceof Error ? jsonError.message : 'Некорректный JSON.',
				});
				return;
			}

			const formTitle = data.title?.trim() || '';
			const importTitle = importPayload?.title?.trim() || '';
			const finalTitle = formTitle || importTitle;

			if (!finalTitle) {
				setError('title', {
					type: 'manual',
					message: 'Укажите название доски или добавьте его в JSON.',
				});
				return;
			}

			const boardResult = await createBoard({ variables: { title: finalTitle } });
			const boardId = boardResult.data?.createBoard?.id as string | undefined;
			if (!boardId) {
				throw new Error('Не удалось создать доску.');
			}

			if (importPayload?.columns?.length) {
				for (const columnSeed of importPayload.columns) {
					if (!columnSeed?.title?.trim()) continue;
					const columnResult = await createColumn({
						variables: { boardId, title: columnSeed.title.trim() },
					});
					const columnId = columnResult.data?.createColumn?.id as string | undefined;
					if (!columnId) continue;

					for (const taskSeed of columnSeed.tasks ?? []) {
						if (!taskSeed?.title?.trim()) continue;
						await createTask({
							variables: {
								columnId,
								title: taskSeed.title.trim(),
								description: taskSeed.description || null,
								dueDate: taskSeed.dueDate || null,
								tags: normalizeTags(taskSeed.tags),
								priority: taskSeed.priority || 'MEDIUM',
								completed: taskSeed.completed ?? false,
							},
						});
					}
				}
			}

			reset();
			onClose();
			onCreated?.();
		} catch (submitError) {
			console.error(submitError);
			alert('Не удалось создать доску. Проверьте JSON и попробуйте снова.');
		} finally {
			setIsSubmitting(false);
		}
	};

	if (!isOpen) return null;

	return (
		<div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 px-4 backdrop-blur-sm">
			<div className="w-full max-w-md rounded-xl border border-gray-200 bg-white p-6 shadow-xl dark:border-gray-700 dark:bg-gray-800">
				<h2 className="mb-4 text-xl font-bold text-gray-900 dark:text-gray-100">Create New Board</h2>
				<form onSubmit={handleSubmit(onSubmit)}>
					<input
						{...register('title')}
						placeholder="Board title"
						className="mb-2 w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-gray-900 placeholder:text-gray-500 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/30 dark:border-gray-600 dark:bg-gray-700 dark:text-gray-100 dark:placeholder:text-gray-400"
					/>
					{errors.title && (
						<p className="text-red-500 text-sm mb-2">{errors.title.message}</p>
					)}
					<div className="mb-2">
						<label className="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-200">
							Импорт из JSON (опционально)
						</label>
						<textarea
							{...register('importJson')}
							placeholder='{"title":"Project","columns":[{"title":"Todo","tasks":[{"title":"Task 1"}]}]}'
							rows={6}
							className="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-xs text-gray-900 placeholder:text-gray-500 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/30 dark:border-gray-600 dark:bg-gray-700 dark:text-gray-100 dark:placeholder:text-gray-400"
						/>
						<div className="mt-2">
							<input
								type="file"
								accept=".json,application/json"
								onChange={handleJsonFileSelect}
								className="block w-full cursor-pointer text-xs text-gray-600 file:mr-3 file:rounded-md file:border-0 file:bg-gray-200 file:px-3 file:py-2 file:text-xs file:font-medium file:text-gray-700 hover:file:bg-gray-300 dark:text-gray-300 dark:file:bg-gray-700 dark:file:text-gray-200 dark:hover:file:bg-gray-600"
							/>
						</div>
					</div>
					{errors.importJson && (
						<p className="text-red-500 text-sm mb-2">{errors.importJson.message}</p>
					)}
					<div className="flex justify-end gap-2">
						<button
							type="button"
							onClick={onClose}
							className="rounded-md border border-gray-300 px-4 py-2 text-gray-700 transition hover:bg-gray-100 dark:border-gray-600 dark:text-gray-200 dark:hover:bg-gray-700"
						>
							Cancel
						</button>
						<button
							type="submit"
							disabled={isSubmitting}
							className="rounded-md bg-blue-600 px-4 py-2 font-medium text-white transition hover:bg-blue-700"
						>
							{isSubmitting ? 'Создание...' : 'Create'}
						</button>
					</div>
				</form>
			</div>
		</div>
	);
}