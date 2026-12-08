package com.nallam.hms.modules.system.repository;

import java.util.Optional;

import com.nallam.hms.modules.system.domain.SystemInfo;

import org.springframework.data.jpa.repository.JpaRepository;

public interface SystemInfoRepository extends JpaRepository<SystemInfo, Long> {

    Optional<SystemInfo> findByKey(String key);
}
