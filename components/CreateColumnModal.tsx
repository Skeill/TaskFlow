'use client';

import { gql, useMutation } from '@apollo/client';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { z } from 'zod';

const CREATE_COLUMN = gql`
  mutation CreateColumn($boardId: ID!, $title: String!) {
    createColumn(boardId: $boardId, title: $title) {
      id
      title
      order
    }
  }
`;

const schema = z.object({
	title: z.string().min(1, 'Title is required'),
});

type FormData = z.infer<typeof schema>;

export function CreateColumnModal({
	isOpen,
	onClose,
	boardId,
	onCreated,
}: {
	isOpen: boolean;
	onClose: () => void;
	boardId: string;
	onCreated?: () => void;
}) {
	const [createColumn] = useMutation(CREATE_COLUMN);
	const {
		register,
		handleSubmit,
		formState: { errors },
		reset,
	} = useForm<FormData>({
		resolver: zodResolver(schema),
	});

	const onSubmit = async (data: FormData) => {
		await createColumn({ variables: { boardId, title: data.title } });
		reset();
		onClose();
		onCreated?.();
	};

	if (!isOpen) return null;

	return (
		<div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
			<div className="bg-white rounded-lg p-6 w-96">
				<h2 className="text-xl font-bold mb-4">Add Column</h2>
				<form onSubmit={handleSubmit(onSubmit)}>
					<input
						{...register('title')}
						placeholder="Column title"
						className="w-full border rounded p-2 mb-2"
					/>
					{errors.title && (
						<p className="text-red-500 text-sm mb-2">{errors.title.message}</p>
					)}
					<div className="flex justify-end gap-2">
						<button
							type="button"
							onClick={onClose}
							className="px-4 py-2 border rounded hover:bg-gray-100"
						>
							Cancel
						</button>
						<button
							type="submit"
							className="px-4 py-2 bg-blue-500 text-white rounded hover:bg-blue-600"
						>
							Create
						</button>
					</div>
				</form>
			</div>
		</div>
	);
}