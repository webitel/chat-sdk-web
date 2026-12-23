import type {
	WebitelImApiGatewayV1Authorization as AccountModel,
	WebitelImApiGatewayV1TokenRequest as AccountTokenParams,
} from '@webitel/api-services/gen/models';

/** Request options of `accountService.issueToken`. */
interface AccountTokenOptions {
	/**
	 * Extra headers for the token request, e.g. `X-Webitel-Device` to bind the
	 * session to a device. `X-Webitel-Access` is never sent: the request runs
	 * before there is a token.
	 */
	headers?: Record<string, string>;
}

export type { AccountModel, AccountTokenOptions, AccountTokenParams };
