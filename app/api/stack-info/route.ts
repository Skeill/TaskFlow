import { promises as fs } from 'fs';
import path from 'path';

export async function GET() {
	try {
		const filePath = path.join(process.cwd(), 'info-ru.txt');
		const content = await fs.readFile(filePath, 'utf-8');

		return new Response(content, {
			status: 200,
			headers: {
				'Content-Type': 'text/plain; charset=utf-8',
				'Cache-Control': 'no-store',
			},
		});
	} catch (error) {
		console.error('Failed to read info-ru.txt', error);
		return new Response('Не удалось загрузить информацию о стеке.', { status: 500 });
	}
}
