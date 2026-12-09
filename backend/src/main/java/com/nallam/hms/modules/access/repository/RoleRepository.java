package com.nallam.hms.modules.access.repository;

import java.util.List;
import java.util.Optional;
import java.util.Set;

import com.nallam.hms.modules.access.domain.Role;

import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface RoleRepository extends JpaRepository<Role, Long> {

    Optional<Role> findByCode(String code);

    @EntityGraph(attributePaths = "permissions")
    List<Role> findAllByOrderBySortOrderAsc();

    @Query("select p.code from Role r join r.permissions p where r.id = :roleId")
    Set<String> permissionCodes(@Param("roleId") Long roleId);
}
