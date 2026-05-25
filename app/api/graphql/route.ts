import { prisma } from '@/lib/prisma';
import { createSchema, createYoga } from 'graphql-yoga';

// Вспомогательная функция для парсинга dueDate
function parseDueDate(value: any): Date | null {
	if (!value) return null;
	if (value instanceof Date) return isNaN(value.getTime()) ? null : value;
	if (typeof value === 'number') {
		const d = new Date(value);
		return isNaN(d.getTime()) ? null : d;
	}
	if (typeof value === 'string') {
		// Если строка вида YYYY-MM-DD, добавим время
		let dateStr = value;
		if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
			dateStr = value + 'T00:00:00Z';
		}
		const d = new Date(dateStr);
		if (!isNaN(d.getTime())) return d;
		// Попробуем как число
		const num = Number(value);
		if (!isNaN(num)) {
			const d2 = new Date(num);
			if (!isNaN(d2.getTime())) return d2;
		}
	}
	return null;
}

function normalizePriority(value: unknown): 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW' {
	if (typeof value !== 'string') return 'MEDIUM';
	const normalized = value.toUpperCase();
	if (normalized === 'CRITICAL' || normalized === 'HIGH' || normalized === 'MEDIUM' || normalized === 'LOW') {
		return normalized;
	}
	return 'MEDIUM';
}

const schema = createSchema({
	typeDefs: `
    type Board {
      id: ID!
      title: String!
      columns: [Column!]!
      createdAt: String!
      updatedAt: String!
    }

    type Column {
      id: ID!
      title: String!
      order: Int!
      tasks: [Task!]!
    }

    type Task {
      id: ID!
      title: String!
      description: String
      order: Int!
      dueDate: String
      tags: [String!]
      priority: String!
      columnId: ID!
      completed: Boolean!
      createdAt: String!
      updatedAt: String!
    }

    type Query {
      boards: [Board!]!
      board(id: ID!): Board
    }

    type Mutation {
      createBoard(title: String!): Board!
      updateBoard(id: ID!, title: String): Board!
      deleteBoard(id: ID!): Boolean!

      createColumn(boardId: ID!, title: String!): Column!
      updateColumn(id: ID!, title: String, order: Int): Column!
      deleteColumn(id: ID!): Boolean!

      createTask(
        columnId: ID!
        title: String!
        description: String
        dueDate: String
        tags: [String!]
        priority: String
        completed: Boolean
      ): Task!

      updateTask(
        id: ID!
        title: String
        description: String
        order: Int
        columnId: ID
        dueDate: String
        tags: [String!]
        priority: String
        completed: Boolean
      ): Task!

      deleteTask(id: ID!): Boolean!
    }
  `,
	resolvers: {
		Query: {
			boards: async () => {
				return prisma.board.findMany({
					include: {
						columns: {
							orderBy: { order: 'asc' },
							include: {
								tasks: {
									orderBy: { order: 'asc' },
								},
							},
						},
					},
				});
			},
			board: async (_, { id }) => {
				return prisma.board.findUnique({
					where: { id },
					include: {
						columns: {
							orderBy: { order: 'asc' },
							include: {
								tasks: {
									orderBy: { order: 'asc' },
								},
							},
						},
					},
				});
			},
		},
		Mutation: {
			createBoard: async (_, { title }) => {
				return prisma.board.create({
					data: { title },
					include: { columns: true },
				});
			},
			updateBoard: async (_, { id, title }) => {
				return prisma.board.update({
					where: { id },
					data: { title },
					include: { columns: true },
				});
			},
			deleteBoard: async (_, { id }) => {
				await prisma.board.delete({ where: { id } });
				return true;
			},
			createColumn: async (_, { boardId, title }) => {
				const board = await prisma.board.findUnique({ where: { id: boardId } });
				if (!board) throw new Error('Board not found');
				const existingColumns = await prisma.column.findMany({
					where: { boardId },
					orderBy: { order: 'asc' },
				});
				const newOrder = existingColumns.length;
				return prisma.column.create({
					data: { title, order: newOrder, boardId },
					include: { tasks: true },
				});
			},
			updateColumn: async (_, { id, title, order }) => {
				return prisma.column.update({
					where: { id },
					data: { title, order },
					include: { tasks: true },
				});
			},
			deleteColumn: async (_, { id }) => {
				await prisma.column.delete({ where: { id } });
				return true;
			},
			createTask: async (_, { columnId, title, description, dueDate, tags, priority, completed }) => {
				const column = await prisma.column.findUnique({ where: { id: columnId } });
				if (!column) throw new Error('Column not found');
				const existingTasks = await prisma.task.findMany({
					where: { columnId },
					orderBy: { order: 'asc' },
				});
				const newOrder = existingTasks.length;
				const dueDateObj = parseDueDate(dueDate);

				const createdTask = await prisma.task.create({
					data: {
						title,
						description,
						order: newOrder,
						columnId,
						dueDate: dueDateObj,
						tags: tags ? JSON.stringify(tags) : null,
						completed: completed ?? false,
					} as any,
				});
				const safePriority = normalizePriority(priority);
				await prisma.$executeRawUnsafe(`UPDATE "Task" SET "priority" = ? WHERE "id" = ?`, safePriority, createdTask.id);
				return { ...createdTask, priority: safePriority };
			},
			updateTask: async (_, { id, title, description, order, columnId, dueDate, tags, priority, completed }) => {
				const data: any = {};
				if (title !== undefined) data.title = title;
				if (description !== undefined) data.description = description;
				if (order !== undefined) data.order = order;
				if (columnId !== undefined) data.columnId = columnId;
				if (tags !== undefined) data.tags = tags ? JSON.stringify(tags) : null;
				if (completed !== undefined) data.completed = completed;
				if (dueDate !== undefined) {
					const dueDateObj = parseDueDate(dueDate);
					data.dueDate = dueDateObj;
				}
				const updatedTask = await prisma.task.update({
					where: { id },
					data,
				});
				if (priority !== undefined) {
					const safePriority = normalizePriority(priority);
					await prisma.$executeRawUnsafe(`UPDATE "Task" SET "priority" = ? WHERE "id" = ?`, safePriority, id);
					return { ...updatedTask, priority: safePriority };
				}
				return updatedTask;
			},
			deleteTask: async (_, { id }) => {
				await prisma.task.delete({ where: { id } });
				return true;
			},
		},
		Task: {
			tags: (parent) => (parent.tags ? JSON.parse(parent.tags) : []),
			priority: async (parent) => {
				if (parent.priority) return normalizePriority(parent.priority);
				const rows = await prisma.$queryRawUnsafe<Array<{ priority: string | null }>>(
					`SELECT "priority" FROM "Task" WHERE "id" = ? LIMIT 1`,
					parent.id
				);
				return normalizePriority(rows?.[0]?.priority ?? 'MEDIUM');
			},
			dueDate: (parent) => (parent.dueDate ? parent.dueDate.toISOString() : null),
			createdAt: (parent) => parent.createdAt.toISOString(),
			updatedAt: (parent) => parent.updatedAt.toISOString(),
		},
	},
});

const { handleRequest } = createYoga({
	schema,
	graphqlEndpoint: '/api/graphql',
	fetchAPI: { Response },
});

export { handleRequest as GET, handleRequest as POST };
