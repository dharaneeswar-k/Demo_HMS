package com.nallam.hms.common.api;

import java.time.Instant;
import java.util.List;

import com.fasterxml.jackson.annotation.JsonInclude;

/**
 * Body of every error response, following lab spec section 25:
 * <pre>
 * { "error": { "code": "VALIDATION_FAILED", "message": "...", "details": [ { "field": "phone", "message": "..." } ],
 *              "path": "/api/v1/...", "timestamp": "2026-12-08T10:00:00Z", "requestId": "..." } }
 * </pre>
 * HTTP status: 400 validation, 401 not signed in, 403 permission, 404 not found, 409 business rule, 500 server fault.
 */
public record ApiErrorResponse(ApiError error) {

    @JsonInclude(JsonInclude.Include.NON_EMPTY)
    public record ApiError(String code, String message, List<FieldError> details, String path, Instant timestamp,
                           String requestId) {
    }

    /** One invalid field: which field and what is wrong, in plain words. */
    public record FieldError(String field, String message) {
    }

    public static ApiErrorResponse of(String code, String message, List<FieldError> details, String path,
                                      Instant timestamp, String requestId) {
        return new ApiErrorResponse(new ApiError(code, message, details == null ? List.of() : details, path, timestamp,
                requestId));
    }
}
