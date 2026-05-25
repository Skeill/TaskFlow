'use client';

import { gql, useMutation } from '@apollo/client';
import { zodResolver } from '@hookform/resolvers/zod';
import { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';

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
      title
      description
      dueDate
      tags
      priority
      completed
    }
  }
`;

const UPDATE_TASK = gql`
  mutation UpdateTask(
    $id: ID!
    $title: String
    $description: String
    $dueDate: String
    $tags: [String!]
    $priority: String
    $completed: Boolean
  ) {
    updateTask(
      id: $id
      title: $title
      description: $description
      dueDate: $dueDate
      tags: $tags
      priority: $priority
      completed: $completed
    ) {
      id
      title
      description
      dueDate
      tags
      priority
      completed
    }
  }
`;

const schema = z.object({
	title: z.string().min(1, 'Title is required'),
	description: z.string().optional(),
	dueDate: z.string().optional(),
	tags: z.string().optional(),
	priority: z.string().optional(),
	completed: z.boolean().optional(),
});

type FormData = z.infer<typeof schema>;

function toDateInputValue(value: string | null | undefined): string {
	if (!value) return '';
	const parsedDate = new Date(value);
	if (isNaN(parsedDate.getTime())) return '';
	return parsedDate.toISOString().split('T')[0];
}

function parseTags(value: string | undefined): string[] {
	if (!value) return [];
	return value
		.split(/[\s,]+/)
		.map((tag) => tag.trim())
		.filter(Boolean);
}

interface Task {
	id: string;
	title: string;
	description: string | null;
	dueDate: string | null;
	tags: string[];
	priority: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';
	completed: boolean;
	columnId: string;
}

export function CreateTaskModal({
	isOpen,
	onClose,
	columnId,
	task,
	onCreated,
}: {
	isOpen: boolean;
	onClose: () => void;
	columnId: string;
	task?: Task;
	onCreated?: () => void;
}) {
	const [createTask] = useMutation(CREATE_TASK);
	const [updateTask] = useMutation(UPDATE_TASK);

	const {
		register,
		handleSubmit,
		formState: { errors },
		reset,
		setValue,
	} = useForm<FormData>({
		resolver: zodResolver(schema),
		defaultValues: {
			title: '',
			description: '',
			dueDate: '',
			tags: '',
			priority: 'MEDIUM',
			completed: false,
		},
	});

	useEffect(() => {
		if (task) {
			setValue('title', task.title);
			setValue('description', task.description || '');
			setValue('dueDate', toDateInputValue(task.dueDate));
			setValue('tags', task.tags.join(', '));
			setValue('priority', task.priority || 'MEDIUM');
			setValue('completed', task.completed);
		} else {
			reset();
		}
	}, [task, setValue, reset]);

	const onSubmit = async (data: FormData) => {
		const tagsArray = parseTags(data.tags);
		// Передаём dueDate как есть (строка YYYY-MM-DD)
		const dueDateValue = data.dueDate || null;

		if (task) {
			// Редактирование
			await updateTask({
				variables: {
					id: task.id,
					title: data.title,
					description: data.description || null,
					dueDate: dueDateValue,
					tags: tagsArray,
					priority: data.priority || 'MEDIUM',
					completed: data.completed || false,
				},
			});
		} else {
			// Создание
			await createTask({
				variables: {
					columnId,
					title: data.title,
					description: data.description || null,
					dueDate: dueDateValue,
					tags: tagsArray,
					priority: data.priority || 'MEDIUM',
					completed: data.completed || false,
				},
			});
		}
		reset();
		onClose();
		onCreated?.();
	};

	if (!isOpen) return null;

	return (
		<div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
			<div className="bg-white dark:bg-gray-800 rounded-lg p-6 w-96">
				<h2 className="text-xl font-bold mb-4">{task ? 'Edit Task' : 'Add Task'}</h2>
				<form onSubmit={handleSubmit(onSubmit)}>
					<input
						{...register('title')}
						placeholder="Task title"
						className="w-full border rounded p-2 mb-2 dark:bg-gray-700 dark:border-gray-600"
					/>
					{errors.title && <p className="text-red-500 text-sm mb-2">{errors.title.message}</p>}
					<textarea
						{...register('description')}
						placeholder="Description (optional)"
						className="w-full border rounded p-2 mb-2 dark:bg-gray-700 dark:border-gray-600"
						rows={3}
					/>
					<input
						{...register('dueDate')}
						type="date"
						className="w-full border rounded p-2 mb-2 dark:bg-gray-700 dark:border-gray-600"
					/>
					<input
						{...register('tags')}
						placeholder="Tags: #frontend #bug"
						className="w-full border rounded p-2 mb-2 dark:bg-gray-700 dark:border-gray-600"
					/>
					<select
						{...register('priority')}
						className="w-full border rounded p-2 mb-2 dark:bg-gray-700 dark:border-gray-600"
					>
						<option value="CRITICAL">Критический</option>
						<option value="HIGH">Высокий</option>
						<option value="MEDIUM">Средний</option>
						<option value="LOW">Низкий</option>
					</select>
					<label className="flex items-center gap-2 mb-4">
						<input type="checkbox" {...register('completed')} />
						<span>Completed</span>
					</label>
					<div className="flex justify-end gap-2">
						<button type="button" onClick={onClose} className="px-4 py-2 border rounded hover:bg-gray-100 dark:hover:bg-gray-700">
							Cancel
						</button>
						<button type="submit" className="px-4 py-2 bg-blue-500 text-white rounded hover:bg-blue-600">
							{task ? 'Update' : 'Create'}
						</button>
					</div>
				</form>
			</div>
		</div>
	);
}