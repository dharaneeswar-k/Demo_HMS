package com.nallam.hms.common.exception;

import java.util.List;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.ConstraintViolationException;

import com.nallam.hms.common.api.ApiErrorResponse;
import com.nallam.hms.common.api.ApiErrorResponse.FieldError;
import com.nallam.hms.common.api.ErrorCodes;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.orm.ObjectOptimisticLockingFailureException;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.authorization.AuthorizationDeniedException;
import org.springframework.web.HttpMediaTypeNotSupportedException;
import org.springframework.web.HttpRequestMethodNotSupportedException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.MissingServletRequestParameterException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;
import org.springframework.web.servlet.resource.NoResourceFoundException;

/**
 * Turns every exception into the one error body. Messages are plain words a counter user can act on; server faults
 * never leak internal details (they are logged with the request id instead).
 */
@RestControllerAdvice
public class GlobalExceptionHandler {

    private static final Logger log = LoggerFactory.getLogger(GlobalExceptionHandler.class);

    private final ErrorResponses errors;

    public GlobalExceptionHandler(ErrorResponses errors) {
        this.errors = errors;
    }

    @ExceptionHandler(BusinessRuleException.class)
    ResponseEntity<ApiErrorResponse> businessRule(BusinessRuleException ex, HttpServletRequest req) {
        return errors.entity(HttpStatus.CONFLICT, ex.getCode(), ex.getMessage(), List.of(), req);
    }

    @ExceptionHandler(UnauthenticatedException.class)
    ResponseEntity<ApiErrorResponse> unauthenticated(UnauthenticatedException ex, HttpServletRequest req) {
        return errors.entity(HttpStatus.UNAUTHORIZED, ex.getCode(), ex.getMessage(), List.of(), req);
    }

    @ExceptionHandler(NotFoundException.class)
    ResponseEntity<ApiErrorResponse> notFound(NotFoundException ex, HttpServletRequest req) {
        return errors.entity(HttpStatus.NOT_FOUND, ErrorCodes.NOT_FOUND, ex.getMessage(), List.of(), req);
    }

    @ExceptionHandler(NoResourceFoundException.class)
    ResponseEntity<ApiErrorResponse> noRoute(NoResourceFoundException ex, HttpServletRequest req) {
        return errors.entity(HttpStatus.NOT_FOUND, ErrorCodes.NOT_FOUND, "This address does not exist.", List.of(), req);
    }

    @ExceptionHandler(MethodArgumentNotValidException.class)
    ResponseEntity<ApiErrorResponse> invalidBody(MethodArgumentNotValidException ex, HttpServletRequest req) {
        List<FieldError> details = ex.getBindingResult().getFieldErrors().stream()
                .map(f -> new FieldError(f.getField(), f.getDefaultMessage()))
                .toList();
        List<FieldError> global = ex.getBindingResult().getGlobalErrors().stream()
                .map(g -> new FieldError(g.getObjectName(), g.getDefaultMessage()))
                .toList();
        return errors.entity(HttpStatus.BAD_REQUEST, ErrorCodes.VALIDATION_FAILED, "Please correct the marked fields.",
                concat(details, global), req);
    }

    @ExceptionHandler(ConstraintViolationException.class)
    ResponseEntity<ApiErrorResponse> invalidParams(ConstraintViolationException ex, HttpServletRequest req) {
        List<FieldError> details = ex.getConstraintViolations().stream()
                .map(v -> new FieldError(lastNode(v.getPropertyPath().toString()), v.getMessage()))
                .toList();
        return errors.entity(HttpStatus.BAD_REQUEST, ErrorCodes.VALIDATION_FAILED, "Please correct the marked fields.",
                details, req);
    }

    @ExceptionHandler({MissingServletRequestParameterException.class, MethodArgumentTypeMismatchException.class})
    ResponseEntity<ApiErrorResponse> badParam(Exception ex, HttpServletRequest req) {
        String name = ex instanceof MissingServletRequestParameterException m ? m.getParameterName()
                : ((MethodArgumentTypeMismatchException) ex).getName();
        return errors.entity(HttpStatus.BAD_REQUEST, ErrorCodes.VALIDATION_FAILED, "Please correct the marked fields.",
                List.of(new FieldError(name, "is missing or has the wrong format")), req);
    }

    @ExceptionHandler(HttpMessageNotReadableException.class)
    ResponseEntity<ApiErrorResponse> unreadable(HttpMessageNotReadableException ex, HttpServletRequest req) {
        return errors.entity(HttpStatus.BAD_REQUEST, ErrorCodes.MALFORMED_REQUEST,
                "The request could not be read. Check the data sent.", List.of(), req);
    }

    @ExceptionHandler(HttpRequestMethodNotSupportedException.class)
    ResponseEntity<ApiErrorResponse> method(HttpRequestMethodNotSupportedException ex, HttpServletRequest req) {
        return errors.entity(HttpStatus.METHOD_NOT_ALLOWED, ErrorCodes.METHOD_NOT_ALLOWED,
                "This action is not allowed on this address.", List.of(), req);
    }

    @ExceptionHandler(HttpMediaTypeNotSupportedException.class)
    ResponseEntity<ApiErrorResponse> mediaType(HttpMediaTypeNotSupportedException ex, HttpServletRequest req) {
        return errors.entity(HttpStatus.UNSUPPORTED_MEDIA_TYPE, ErrorCodes.UNSUPPORTED_MEDIA_TYPE,
                "Send the data as JSON.", List.of(), req);
    }

    /** Someone else saved the same record first (optimistic locking on the {@code version} column). */
    @ExceptionHandler(ObjectOptimisticLockingFailureException.class)
    ResponseEntity<ApiErrorResponse> stale(ObjectOptimisticLockingFailureException ex, HttpServletRequest req) {
        return errors.entity(HttpStatus.CONFLICT, ErrorCodes.STALE_DATA,
                "Someone else changed this record. Reload it and try again.", List.of(), req);
    }

    /** {@code @PreAuthorize} refused the call: the user is signed in but lacks the permission. */
    @ExceptionHandler({AccessDeniedException.class, AuthorizationDeniedException.class})
    ResponseEntity<ApiErrorResponse> denied(RuntimeException ex, HttpServletRequest req) {
        return errors.entity(HttpStatus.FORBIDDEN, ErrorCodes.FORBIDDEN, "You are not allowed to do this.", List.of(),
                req);
    }

    @ExceptionHandler(Exception.class)
    ResponseEntity<ApiErrorResponse> unexpected(Exception ex, HttpServletRequest req) {
        log.error("Unexpected error on {} {}", req.getMethod(), req.getRequestURI(), ex);
        return errors.entity(HttpStatus.INTERNAL_SERVER_ERROR, ErrorCodes.INTERNAL_ERROR,
                "Something went wrong on the server. Quote the request id to support.", List.of(), req);
    }

    private static String lastNode(String path) {
        int dot = path.lastIndexOf('.');
        return dot < 0 ? path : path.substring(dot + 1);
    }

    private static List<FieldError> concat(List<FieldError> a, List<FieldError> b) {
        return b.isEmpty() ? a : java.util.stream.Stream.concat(a.stream(), b.stream()).toList();
    }
}
