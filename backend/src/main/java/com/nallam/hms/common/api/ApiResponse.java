package com.nallam.hms.common.api;

import java.util.Map;

import com.fasterxml.jackson.annotation.JsonInclude;

/**
 * Body of every successful API response: {@code { "data": ..., "meta": { ... } }}.
 *
 * <p>Errors use {@link ApiErrorResponse} instead ({@code { "error": { ... } }}), so a client can tell success from
 * failure by the top-level key as well as by the HTTP status.
 *
 * @param data the result (object, list or null)
 * @param meta optional extra facts (paging, totals); left out of the JSON when empty
 */
@JsonInclude(JsonInclude.Include.NON_EMPTY)
public record ApiResponse<T>(T data, Map<String, Object> meta) {

    public static <T> ApiResponse<T> of(T data) {
        return new ApiResponse<>(data, Map.of());
    }

    public static <T> ApiResponse<T> of(T data, Map<String, Object> meta) {
        return new ApiResponse<>(data, meta == null ? Map.of() : Map.copyOf(meta));
    }
}
