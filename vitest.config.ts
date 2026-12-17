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
		coverage: {
			provider: 'v8',
			// without `include` untested files would be invisible instead of 0%
			include: [
				'src/**/*.{js,ts,vue}',
			],
			exclude: [
				'**/*.d.ts',
				'**/*.{test,spec,config}.*',
				'**/{__tests__,tests,test,e2e,gen,gen-wire,locale}/**',
			],
		},
	},
});
