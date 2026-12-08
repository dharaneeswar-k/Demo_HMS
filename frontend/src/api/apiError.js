// Turns any failed API call into one shape the screens can show:
//   { status, code, message, details: [{ field, message }], requestId }
// The backend always answers errors as { error: { code, message, details, path, timestamp, requestId } }
// (docs/production/ARCHITECTURE.md, "API conventions"); network faults and odd replies are mapped here too.

const FALLBACK = {
  FETCH_ERROR: 'Cannot reach the server. Check the network or that the backend is running.',
  TIMEOUT_ERROR: 'The server took too long to answer. Try again.',
  PARSING_ERROR: 'The server sent an answer the app cannot read.',
  UNKNOWN: 'Something went wrong. Try again.',
};

/** @param {unknown} error  an RTK Query error ({ status, data }) or anything thrown */
export function normalizeApiError(error) {
  if (!error || typeof error !== 'object') {
    return { status: 0, code: 'UNKNOWN', message: FALLBACK.UNKNOWN, details: [], requestId: null };
  }
  const { status, data } = /** @type {{status: any, data: any}} */ (error);
  const body = data && typeof data === 'object' ? data.error : null;
  if (body && typeof body === 'object') {
    return {
      status: typeof status === 'number' ? status : 0,
      code: body.code || 'UNKNOWN',
      message: body.message || FALLBACK.UNKNOWN,
      details: Array.isArray(body.details) ? body.details : [],
      requestId: body.requestId || null,
    };
  }
  if (typeof status === 'string') {
    return { status: 0, code: status, message: FALLBACK[status] || FALLBACK.UNKNOWN, details: [], requestId: null };
  }
  return {
    status: typeof status === 'number' ? status : 0,
    code: 'UNKNOWN',
    message: status === 503 ? 'The service is not available right now.' : FALLBACK.UNKNOWN,
    details: [],
    requestId: null,
  };
}

/** Field errors as { fieldName: message } - handy for React Hook Form's setError. */
export function fieldErrors(normalized) {
  return Object.fromEntries((normalized?.details || []).map((d) => [d.field, d.message]));
}
