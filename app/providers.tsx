'use client';

import { ApolloClient, ApolloProvider, HttpLink, InMemoryCache } from '@apollo/client';
import { ReactNode } from 'react';

const client = new ApolloClient({
	link: new HttpLink({ uri: '/api/graphql' }),
	cache: new InMemoryCache({
		typePolicies: {
			Task: {
				keyFields: ['id'],
			},
			Column: {
				keyFields: ['id'],
			},
			Board: {
				keyFields: ['id'],
			},
		},
	}),
});

export function Providers({ children }: { children: ReactNode }) {
	return <ApolloProvider client={client}>{children}</ApolloProvider>;
}