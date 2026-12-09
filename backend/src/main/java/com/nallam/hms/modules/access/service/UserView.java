package com.nallam.hms.modules.access.service;

/** A staff account as other modules see it (no password data). */
public record UserView(Long id, String username, String fullName, String designation, String phone,
                       String roleCode, String roleName, Long roleId, boolean active) {
}
