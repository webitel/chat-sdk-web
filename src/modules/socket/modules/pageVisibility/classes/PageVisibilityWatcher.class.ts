/**
 * Calls `onVisible` when the page becomes visible again (`visibilitychange`),
 * between `start()` and `stop()`. Does nothing without
 * `document.addEventListener` (Node, SSR, workers, React Native).
 */
export class PageVisibilityWatcher {
	private onVisible: () => void;
	private watching = false;

	constructor({
		onVisible,
	}: {
		onVisible: () => void;
	}) {
		this.onVisible = onVisible;
	}

	private handleChange = () => {
		if (document.visibilityState === 'visible') {
			this.onVisible();
		}
	};

	start(): void {
		// `typeof` guards only a bare identifier: `document?.x` throws where
		// document is not declared at all (Node, SSR)
		if (
			this.watching ||
			typeof document === 'undefined' ||
			typeof document.addEventListener !== 'function'
		) {
			return;
		}
		document.addEventListener('visibilitychange', this.handleChange);
		this.watching = true;
	}

	stop(): void {
		if (!this.watching) {
			return;
		}
		document.removeEventListener('visibilitychange', this.handleChange);
		this.watching = false;
	}
}
