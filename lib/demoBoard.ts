import demoBoardData from '@/demo-board.json';

export type DemoTaskPriority = 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';

export interface DemoBoardTask {
	title: string;
	description?: string | null;
	dueDate?: string | null;
	tags?: string[];
	priority?: DemoTaskPriority;
	completed?: boolean;
	order?: number;
}

export interface DemoBoardColumn {
	title: string;
	order?: number;
	tasks: DemoBoardTask[];
}

export interface DemoBoardData {
	title: string;
	columns: DemoBoardColumn[];
}

export const DEMO_BOARD = demoBoardData as DemoBoardData;
export const DEMO_BOARD_TITLE = DEMO_BOARD.title;
export const DEMO_BOARD_COLUMNS = DEMO_BOARD.columns;
