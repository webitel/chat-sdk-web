import vue from '@vitejs/plugin-vue';
import { defineConfig } from 'vite';
import dts from 'vite-plugin-dts';
import pkg from './package.json' with { type: 'json' };

// Runtime packages the consumer installs (`dependencies` + `peerDependencies`)
// stay imports in dist/index.js, so the app gets one copy of each, deduped
// with its own. `lodash/*` is aliased to `lodash-es/*` below, so match subpaths.
// `@webitel/api-services` is a devDependency and is NOT listed: it ships
// TypeScript sources only (its exports point at .ts files), so the parts we
// use (transformers, case converters) are compiled into dist/index.js.
const externalPackages = [
	...Object.keys(pkg.dependencies ?? {}),
	...Object.keys(pkg.peerDependencies ?? {}),
];
const isExternal = (id: string) =>
	externalPackages.some((name) => id === name || id.startsWith(`${name}/`));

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
			// one dist/index.d.ts (API Extractor) instead of a .d.ts per source file
			rollupTypes: true,
			// inline the @webitel/api-services models our public types alias, so
			// dist/index.d.ts does not import a package consumers do not install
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
			external: isExternal,
		},
	},
	resolve: {
		alias: [
			// src imports `lodash/<fn>`; ship `lodash-es/<fn>.js`. lodash-es has no
			// `exports` map, so Node's ESM loader needs the file extension.
			{
				find: /^lodash\/(.+)$/,
				replacement: 'lodash-es/$1.js',
			},
		],
	},
});
