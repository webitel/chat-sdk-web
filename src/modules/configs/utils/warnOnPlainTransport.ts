const PLAIN_PROTOCOLS = new Set([
	'http:',
	'ws:',
]);

const LOCAL_HOSTS = new Set([
	'localhost',
	'127.0.0.1',
	'[::1]',
]);

/**
 * Warns once per config when `baseUrl` is `http://` or `ws://` on a host other
 * than this machine: the access token is sent with every request and on the
 * socket, and without TLS it travels in clear text. A relative `baseUrl`
 * (same origin as the page) is not checked.
 */
const warnOnPlainTransport = (baseUrl: string): void => {
	let url: URL;
	try {
		url = new URL(baseUrl);
	} catch {
		return;
	}
	if (!PLAIN_PROTOCOLS.has(url.protocol)) return;
	if (LOCAL_HOSTS.has(url.hostname) || url.hostname.endsWith('.localhost')) {
		return;
	}
	console.warn(
		`[chat-web-sdk] baseUrl "${url.origin}" is not https/wss: the access token is sent without TLS.`,
	);
};

export { warnOnPlainTransport };
