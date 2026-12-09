package com.nallam.hms.modules.access.service;

import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.regex.Pattern;

import com.nallam.hms.common.exception.BusinessRuleException;
import com.nallam.hms.modules.access.domain.Permission;
import com.nallam.hms.modules.access.domain.Role;
import com.nallam.hms.modules.access.domain.UserAccount;
import com.nallam.hms.modules.access.repository.PermissionRepository;
import com.nallam.hms.modules.access.repository.RoleRepository;
import com.nallam.hms.modules.access.repository.UserAccountRepository;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Who exists and what they may do. This is the access module's public face: other modules (auth today, the Users
 * screen in P1-08) call these methods and never its repositories or entities (checked by ArchitectureTest).
 */
@Service
public class AccessService {

    /** Same rule as the prototype's User Accounts screen (users.js saveUser). */
    private static final Pattern USERNAME = Pattern.compile("^[a-z][a-z0-9._]{2,19}$");

    private final UserAccountRepository users;
    private final RoleRepository roles;
    private final PermissionRepository permissions;

    public AccessService(UserAccountRepository users, RoleRepository roles, PermissionRepository permissions) {
        this.users = users;
        this.roles = roles;
        this.permissions = permissions;
    }

    /** Usernames are matched without regard to case or surrounding spaces, as in the prototype. */
    public static String normaliseUsername(String username) {
        return username == null ? "" : username.trim().toLowerCase(java.util.Locale.ROOT);
    }

    @Transactional(readOnly = true)
    public Optional<UserView> findUserByUsername(String username) {
        return users.findByUsername(normaliseUsername(username)).map(AccessService::view);
    }

    @Transactional(readOnly = true)
    public Optional<UserView> findUser(Long id) {
        return users.findWithRoleById(id).map(AccessService::view);
    }

    @Transactional(readOnly = true)
    public Set<String> permissionCodes(Long roleId) {
        return roles.permissionCodes(roleId);
    }

    @Transactional(readOnly = true)
    public boolean anyUserExists() {
        return users.count() > 0;
    }

    @Transactional
    public UserView createUser(NewUser input) {
        String username = normaliseUsername(input.username());
        if (!USERNAME.matcher(username).matches()) {
            throw new BusinessRuleException("USERNAME_FORMAT",
                    "Username: 3-20 lowercase letters or numbers, starting with a letter.");
        }
        if (input.fullName() == null || input.fullName().isBlank()) {
            throw new BusinessRuleException("FULL_NAME_REQUIRED", "Enter the person's full name.");
        }
        if (users.existsByUsername(username)) {
            throw new BusinessRuleException("USERNAME_TAKEN", "Username \"" + username + "\" is already taken.");
        }
        Role role = roles.findByCode(input.roleCode())
                .orElseThrow(() -> new BusinessRuleException("ROLE_UNKNOWN", "Select a role."));
        UserAccount saved = users.save(new UserAccount(username, input.fullName().trim(), input.designation(),
                input.phone(), role));
        return view(saved);
    }

    /** All roles in display order, each with its permission codes (the access matrix). */
    @Transactional(readOnly = true)
    public List<RoleView> roles() {
        Map<Long, Long> counts = new HashMap<>();
        for (Object[] row : users.countActiveByRole()) {
            counts.put((Long) row[0], (Long) row[1]);
        }
        return roles.findAllByOrderBySortOrderAsc().stream()
                .map(r -> new RoleView(r.getCode(), r.getName(), r.getDescription(), counts.getOrDefault(r.getId(), 0L),
                        r.getPermissions().stream().map(Permission::getCode).sorted().toList()))
                .toList();
    }

    /** Every permission code, grouped by module, with the roles that hold it. */
    @Transactional(readOnly = true)
    public List<PermissionView> permissions() {
        Map<String, List<String>> holders = new HashMap<>();
        for (Role r : roles.findAllByOrderBySortOrderAsc()) {
            for (Permission p : r.getPermissions()) {
                holders.computeIfAbsent(p.getCode(), k -> new java.util.ArrayList<>()).add(r.getCode());
            }
        }
        return permissions.findAllByOrderByModuleAscCodeAsc().stream()
                .map(p -> new PermissionView(p.getCode(), p.getModule(), p.getDescription(),
                        holders.getOrDefault(p.getCode(), List.of())))
                .sorted(Comparator.comparing(PermissionView::module).thenComparing(PermissionView::code))
                .toList();
    }

    private static UserView view(UserAccount u) {
        Role r = u.getRole();
        return new UserView(u.getId(), u.getUsername(), u.getFullName(), u.getDesignation(), u.getPhone(),
                r.getCode(), r.getName(), r.getId(), u.isActive());
    }
}
