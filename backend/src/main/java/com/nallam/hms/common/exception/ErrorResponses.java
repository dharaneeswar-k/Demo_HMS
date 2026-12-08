package com.nallam.hms.common.exception;

import java.io.IOException;
import java.time.Clock;
import java.time.Instant;
import java.util.List;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.nallam.hms.common.api.ApiErrorResponse;
import com.nallam.hms.common.web.RequestIdFilter;

import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Component;

/** Builds the one error body ({@link ApiErrorResponse}) for the exception handler and the security filters. */
@Component
public class ErrorResponses {

    private final Clock clock;
    private final ObjectMapper objectMapper;

    public ErrorResponses(Clock clock, ObjectMapper objectMapper) {
        this.clock = clock;
        this.objectMapper = objectMapper;
    }

    public ApiErrorResponse body(String code, String message, List<ApiErrorResponse.FieldError> details,
                                 HttpServletRequest request) {
        return ApiErrorResponse.of(code, message, details, request.getRequestURI(), Instant.now(clock),
                RequestIdFilter.current(request));
    }

    public ResponseEntity<ApiErrorResponse> entity(HttpStatus status, String code, String message,
                                                   List<ApiErrorResponse.FieldError> details,
                                                   HttpServletRequest request) {
        return ResponseEntity.status(status).contentType(MediaType.APPLICATION_JSON)
                .body(body(code, message, details, request));
    }

    /** Writes the error straight to the response (used where no controller is involved, e.g. security filters). */
    public void write(HttpServletResponse response, HttpStatus status, String code, String message,
                      HttpServletRequest request) throws IOException {
        response.setStatus(status.value());
        response.setContentType(MediaType.APPLICATION_JSON_VALUE);
        response.setCharacterEncoding("UTF-8");
        objectMapper.writeValue(response.getOutputStream(), body(code, message, List.of(), request));
    }
}
