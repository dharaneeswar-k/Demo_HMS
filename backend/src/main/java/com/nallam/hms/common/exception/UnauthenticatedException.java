package com.nallam.hms.common.exception;

/**
 * Sign-in refused (HTTP 401): wrong password, account locked or inactive. The code tells the screen which message
 * to show; the message is already in plain words.
 */
public class UnauthenticatedException extends RuntimeException {

    private final String code;

    public UnauthenticatedException(String code, String message) {
        super(message);
        this.code = code;
    }

    public String getCode() {
        return code;
    }
}
