package com.nallam.hms.modules.access.api;

import java.util.List;

import com.nallam.hms.common.api.ApiResponse;
import com.nallam.hms.modules.access.service.AccessService;
import com.nallam.hms.modules.access.service.PermissionView;
import com.nallam.hms.modules.access.service.RoleView;

import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Read-only access matrix ("What each role can open" in the prototype's User Accounts screen). Roles are fixed; a
 * change to a role's permissions is a new migration, reviewed by both developers.
 */
@RestController
@RequestMapping("/api/v1/access")
public class AccessController {

    private final AccessService access;

    public AccessController(AccessService access) {
        this.access = access;
    }

    @GetMapping("/roles")
    @PreAuthorize("hasAuthority('users.manage')")
    public ApiResponse<List<RoleView>> roles() {
        return ApiResponse.of(access.roles());
    }

    @GetMapping("/permissions")
    @PreAuthorize("hasAuthority('users.manage')")
    public ApiResponse<List<PermissionView>> permissions() {
        return ApiResponse.of(access.permissions());
    }
}
