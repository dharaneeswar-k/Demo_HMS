package com.nallam.hms.modules.access.domain;

import com.nallam.hms.common.persistence.BaseEntity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;

/** One permission code, e.g. {@code patient.register} (table {@code permissions}, migration V2). */
@Entity
@Table(name = "permissions")
public class Permission extends BaseEntity {

    @Column(nullable = false, unique = true, length = 60)
    private String code;

    @Column(nullable = false, length = 40)
    private String module;

    @Column(length = 255)
    private String description;

    protected Permission() {
    }

    public String getCode() {
        return code;
    }

    public String getModule() {
        return module;
    }

    public String getDescription() {
        return description;
    }
}
