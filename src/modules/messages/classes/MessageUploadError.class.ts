/**
 * A send with files that failed while uploading them, before the message
 * went out. `cause` is the upload's own error: an axios error when the
 * server answered.
 */
export class MessageUploadError extends Error {
	constructor(cause: unknown) {
		super('The files of the message were not uploaded', {
			cause,
		});
		this.name = 'MessageUploadError';
	}
}
