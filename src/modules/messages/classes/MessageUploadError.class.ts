/** The files of a send did not upload, so it did not go out. `cause` is the upload's own error. */
export class MessageUploadError extends Error {
	constructor(cause: unknown) {
		super('The files of the message were not uploaded', {
			cause,
		});
		this.name = 'MessageUploadError';
	}
}
