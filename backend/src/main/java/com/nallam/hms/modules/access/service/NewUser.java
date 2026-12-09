package com.nallam.hms.modules.access.service;

/** What is needed to create a staff account (used by the account seeder now, the Users screen in P1-08). */
public record NewUser(String username, String fullName, String designation, String phone, String roleCode) {
}
