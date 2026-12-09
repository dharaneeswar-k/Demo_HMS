package com.nallam.hms.modules.access.service;

import java.util.List;

/** A permission code with the roles that have it. */
public record PermissionView(String code, String module, String description, List<String> roles) {
}
