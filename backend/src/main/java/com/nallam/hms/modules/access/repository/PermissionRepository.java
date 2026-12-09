package com.nallam.hms.modules.access.repository;

import java.util.List;

import com.nallam.hms.modules.access.domain.Permission;

import org.springframework.data.jpa.repository.JpaRepository;

public interface PermissionRepository extends JpaRepository<Permission, Long> {

    List<Permission> findAllByOrderByModuleAscCodeAsc();
}
