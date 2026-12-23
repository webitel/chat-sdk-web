import vue from '@vitejs/plugin-vue';
import { defineConfig } from 'vite';
import dts from 'vite-plugin-dts';
import pkg from './package.json' with { type: 'json' };

export default defineConfig({
	plugins: [
		vue({
			features: {
				customElement: true,
			},
		}),
		dts({
			tsconfigPath: 'tsconfig.build.json',
			include: [
				'src',
			],
			// tests are not part of the published package
			exclude: [
				'src/**/__tests__/**',
			],
			// one dist/index.d.ts with the api-services models inlined:
			// consumers don't install @webitel/api-services
			rollupTypes: true,
			bundledPackages: [
				'@webitel/api-services',
			],
		}),
	],
	build: {
		sourcemap: true,
		lib: {
			entry: 'src/index.ts',
			formats: [
				'es',
			],
			fileName: 'index',
		},
		rollupOptions: {
			// the app installs these: import them, don't bundle them (subpaths too)
			external: Object.keys({
				...pkg.dependencies,
				...pkg.peerDependencies,
			}).map((name) => new RegExp(`^${name}(/|$)`)),
		},
	},
	resolve: {
		// lodash/isEqual → lodash-es/isEqual.js: lodash-es has no `exports` map,
		// so Node's ESM loader needs the extension
		alias: [
			{
				find: /^lodash\/(.+)$/,
				replacement: 'lodash-es/$1.js',
			},
		],
	},
});
