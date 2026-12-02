import { defineConfig } from 'vitest/config';

export default defineConfig({
	resolve: {
		alias: {
			lodash: 'lodash-es',
		},
	},
	test: {
		environment: 'node',
		// spies made with vi.spyOn are restored before each test
		restoreMocks: true,
		include: [
			'src/**/__tests__/**/*.test.ts',
		],
	},
});
