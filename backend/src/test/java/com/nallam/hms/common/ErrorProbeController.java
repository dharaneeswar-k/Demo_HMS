package com.nallam.hms.common;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;

import com.nallam.hms.common.api.ApiResponse;
import com.nallam.hms.common.exception.BusinessRuleException;
import com.nallam.hms.common.exception.NotFoundException;

import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Test-only endpoints that raise each kind of error, to prove the common error format. Not in the main code. */
@RestController
@RequestMapping("/api/v1/test-probe")
class ErrorProbeController {

    record PatientForm(@NotBlank(message = "Name is required") String name,
                       @Pattern(regexp = "^[6-9]\\d{9}$", message = "Enter a 10-digit Indian mobile number")
                       String phone) {
    }

    @PostMapping("/validate")
    ApiResponse<String> validate(@Valid @RequestBody PatientForm form) {
        return ApiResponse.of("ok " + form.name());
    }

    @GetMapping("/business")
    ApiResponse<String> business() {
        throw new BusinessRuleException("LR-3", "Payment is not cleared - collect the balance first.");
    }

    @GetMapping("/missing")
    ApiResponse<String> missing() {
        throw new NotFoundException("Patient", "NH-UH-000000");
    }

    @GetMapping("/boom")
    ApiResponse<String> boom() {
        throw new IllegalStateException("secret internal detail");
    }

    @GetMapping("/needs-permission")
    @PreAuthorize("hasAuthority('patient.register')")
    ApiResponse<String> needsPermission() {
        return ApiResponse.of("allowed");
    }

    @GetMapping("/signed-in")
    ApiResponse<String> signedIn() {
        return ApiResponse.of("hello");
    }
}
