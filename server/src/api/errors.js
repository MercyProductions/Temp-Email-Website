/**
 * Uniform API error shape:  { "error": { "code": "...", "message": "..." } }
 * Every route throws ApiError; the express error middleware formats it.
 */
export class ApiError extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export const errors = {
  notFound: () => new ApiError(404, 'INBOX_NOT_FOUND', 'No inbox exists with that id.'),
  expired: () => new ApiError(410, 'INBOX_EXPIRED', 'This inbox has expired and its messages were deleted.'),
  invalidToken: () => new ApiError(401, 'INVALID_TOKEN', 'A valid inbox access token is required.'),
  messageNotFound: () => new ApiError(404, 'MESSAGE_NOT_FOUND', 'No message exists with that id in this inbox.'),
  validation: (message) => new ApiError(400, 'VALIDATION_ERROR', message),
  addressTaken: () => new ApiError(409, 'ADDRESS_TAKEN', 'That address is currently in use by an active inbox. Try another name, or wait for it to expire.'),
};
