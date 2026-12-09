package com.nallam.hms.modules.access.service;

import java.util.List;

/** A role with its permission codes and the number of active users holding it. */
public record RoleView(String code, String name, String description, long activeUsers, List<String> permissions) {
}
