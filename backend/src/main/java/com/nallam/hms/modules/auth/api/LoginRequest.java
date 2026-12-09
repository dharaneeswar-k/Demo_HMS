package com.nallam.hms.modules.auth.api;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record LoginRequest(
        @NotBlank(message = "Enter your username") @Size(max = 40, message = "Username is too long") String username,
        @NotBlank(message = "Enter your password") @Size(max = 128, message = "Password is too long") String password) {

    @Override
    public String toString() {
        return "LoginRequest[username=" + username + ", password=***]"; // never log a password
    }
}
