// Keeps docs/uk in step with the English docs, which are the source of truth.
// Each translation records a hash of the English file it was made from.
//
//   node scripts/docs-uk.mjs                  list translations that fell behind
//   node scripts/docs-uk.mjs sync <file.md>…  record the current English hash
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';

process.chdir(new URL('..', import.meta.url).pathname);

const MARKER = /^<!-- source: \S+ sha256:(\w+) -->\n/;
const toSource = (name) => (name === 'README.md' ? name : `docs/${name}`);
const toHash = (path) =>
	createHash('sha256').update(readFileSync(path)).digest('hex').slice(0, 12);

const [command, ...names] = process.argv.slice(2);

if (command === 'sync') {
	if (!names.length) {
		console.error('Name the translations to sync, e.g. timeline.md');
		process.exit(1);
	}
	for (const name of names) {
		const path = `docs/uk/${name}`;
		const source = toSource(name);
		const body = readFileSync(path, 'utf8').replace(MARKER, '');
		writeFileSync(
			path,
			`<!-- source: ${source} sha256:${toHash(source)} -->\n${body}`,
		);
		console.log(`${path}: in step with ${source}`);
	}
} else {
	const guides = readdirSync('docs').filter((name) => name.endsWith('.md'));
	const problems = [
		'README.md',
		...guides,
	].flatMap((name) => {
		const path = `docs/uk/${name}`;
		const source = toSource(name);
		if (!existsSync(path))
			return [
				`${source} has no translation (${path})`,
			];
		const recorded = readFileSync(path, 'utf8').match(MARKER)?.[1];
		return recorded === toHash(source)
			? []
			: [
					`${path} is behind ${source}: update it, then run "npm run docs:uk:sync -- ${name}"`,
				];
	});
	// Warnings only: a stale translation must not block a fix.
	const prefix = process.env.GITHUB_ACTIONS ? '::warning::' : '';
	for (const problem of problems) console.log(`${prefix}${problem}`);
	if (!problems.length) console.log('Ukrainian docs are in step');
}
