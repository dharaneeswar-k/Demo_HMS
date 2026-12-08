package com.nallam.hms.modules.system.domain;

import com.nallam.hms.common.persistence.BaseEntity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;

/** Facts about the installed database (table {@code system_info}, migration V1). */
@Entity
@Table(name = "system_info")
public class SystemInfo extends BaseEntity {

    @Column(name = "info_key", nullable = false, unique = true, length = 60)
    private String key;

    @Column(name = "info_value", nullable = false)
    private String value;

    protected SystemInfo() {
    }

    public SystemInfo(String key, String value) {
        this.key = key;
        this.value = value;
    }

    public String getKey() {
        return key;
    }

    public String getValue() {
        return value;
    }
}
