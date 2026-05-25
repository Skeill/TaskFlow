'use client';

import { CreateBoardModal } from "@/components/CreateBoardModal";
import { Sidebar } from "@/components/Sidebar";
import { Inter } from "next/font/google";
import { useEffect, useState } from "react";
import "./globals.css";
import { Providers } from "./providers";

const inter = Inter({ subsets: ["latin"] });

export default function RootLayout({
	children,
}: Readonly<{
	children: React.ReactNode;
}>) {
	return (
		<html lang="en" suppressHydrationWarning>
			<body className={inter.className}>
				<Providers>
					<LayoutContent>{children}</LayoutContent>
				</Providers>
			</body>
		</html>
	);
}

function LayoutContent({ children }: { children: React.ReactNode }) {
	const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);

	useEffect(() => {
		const handleOpenModal = () => setIsCreateModalOpen(true);
		window.addEventListener('openCreateBoardModal', handleOpenModal);
		return () => window.removeEventListener('openCreateBoardModal', handleOpenModal);
	}, []);

	const handleBoardCreated = () => {
		// Событие для обновления сайдбара
		window.dispatchEvent(new Event('boardCreated'));
	};

	return (
		<div className="flex h-screen">
			<aside data-tour="boards-sidebar" className="w-64 flex-shrink-0 border-r border-gray-200 dark:border-gray-700">
				<Sidebar />
			</aside>
			<main className="flex-1 overflow-auto bg-white dark:bg-gray-950">
				{children}
			</main>
			<CreateBoardModal
				isOpen={isCreateModalOpen}
				onClose={() => setIsCreateModalOpen(false)}
				onCreated={handleBoardCreated}
			/>
		</div>
	);
}