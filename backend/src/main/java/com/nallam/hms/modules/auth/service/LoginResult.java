package com.nallam.hms.modules.auth.service;

/** A successful sign-in: the token (shown to the browser once) and the profile. */
public record LoginResult(String token, SignedInProfile user) {
}
