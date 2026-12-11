import { describe, expect, it } from 'vitest';

import {
	CONTACT_CENTRE_CONTACT_TYPE,
	isContactCentreMember,
	isInternalThread,
} from '../utils/contactCentre';
import { bot, client, colleague, operator } from './helpers/workspace';

describe('isContactCentreMember', () => {
	it('puts operators and bots on the contact-centre side', () => {
		expect(isContactCentreMember(operator)).toBe(true);
		expect(isContactCentreMember(bot)).toBe(true);
		expect(
			isContactCentreMember({
				contact: {
					type: CONTACT_CENTRE_CONTACT_TYPE,
				},
			}),
		).toBe(true);
	});

	it('puts clients and unknown members on the client side', () => {
		expect(isContactCentreMember(client)).toBe(false);
		expect(isContactCentreMember(undefined)).toBe(false);
		expect(isContactCentreMember({})).toBe(false);
		expect(
			isContactCentreMember({
				contact: {
					isBot: false,
				},
			}),
		).toBe(false);
	});
});

describe('isInternalThread', () => {
	it('is a thread with no client', () => {
		expect(
			isInternalThread([
				operator,
				colleague,
				bot,
			]),
		).toBe(true);
	});

	it('is not a thread with a client', () => {
		expect(
			isInternalThread([
				operator,
				client,
			]),
		).toBe(false);
	});

	it('is not a thread whose members are not known', () => {
		expect(isInternalThread([])).toBe(false);
		expect(isInternalThread(undefined)).toBe(false);
	});
});
