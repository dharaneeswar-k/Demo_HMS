package com.nallam.hms.common.exception;

/**
 * A business rule refused the action (HTTP 409). The code names the rule (e.g. {@code LR-3}, {@code PH-DISCOUNT-LIMIT})
 * and the message says, in plain words, what the user must do ("Payment is not cleared - collect the balance first").
 */
public class BusinessRuleException extends RuntimeException {

    private final String code;

    public BusinessRuleException(String code, String message) {
        super(message);
        this.code = code;
    }

    public String getCode() {
        return code;
    }
}
