package com.nallam.hms.common.exception;

/** The record does not exist (HTTP 404). Example: {@code new NotFoundException("Patient", "NH-UH-026175")}. */
public class NotFoundException extends RuntimeException {

    public NotFoundException(String what, Object id) {
        super(what + " " + id + " was not found.");
    }
}
