package com.nallam.hms.modules.system.service;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDateTime;

import com.nallam.hms.common.config.HmsProperties;
import com.nallam.hms.modules.system.repository.SystemInfoRepository;

import org.flywaydb.core.Flyway;
import org.flywaydb.core.api.MigrationInfo;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.boot.info.BuildProperties;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

/**
 * Is the server up and can it reach MySQL? Used by the frontend's connection check, by both developers after setup,
 * and later by the hosting server's monitor.
 */
@Service
public class HealthService {

    private static final Logger log = LoggerFactory.getLogger(HealthService.class);

    private final JdbcTemplate jdbc;
    private final Flyway flyway;
    private final SystemInfoRepository systemInfo;
    private final HmsProperties props;
    private final Clock clock;
    private final String version;

    public HealthService(JdbcTemplate jdbc, Flyway flyway, SystemInfoRepository systemInfo, HmsProperties props,
                         Clock clock, ObjectProvider<BuildProperties> build) {
        this.jdbc = jdbc;
        this.flyway = flyway;
        this.systemInfo = systemInfo;
        this.props = props;
        this.clock = clock;
        BuildProperties b = build.getIfAvailable();
        this.version = b != null ? b.getVersion() : "dev";
    }

    /**
     * Not {@code @Transactional} on purpose: opening a transaction needs a database connection, and the check must still
     * answer (DOWN, HTTP 503) when MySQL is not reachable.
     */
    public HealthStatus check() {
        Instant now = Instant.now(clock);
        LocalDateTime hospitalTime = LocalDateTime.ofInstant(now, props.businessTimeZone());
        HealthStatus.Database db;
        try {
            String mysqlVersion = jdbc.queryForObject("SELECT VERSION()", String.class);
            MigrationInfo current = flyway.info().current();
            String baseline = systemInfo.findByKey("schema.baseline").map(i -> i.getValue()).orElse(null);
            db = new HealthStatus.Database("UP", "MySQL", mysqlVersion,
                    current == null ? null : current.getVersion().getVersion(), baseline);
        } catch (RuntimeException ex) {
            log.warn("Health check: database not reachable: {}", ex.getMessage());
            db = new HealthStatus.Database("DOWN", "MySQL", null, null, null);
        }
        String status = "UP".equals(db.status()) ? "UP" : "DOWN";
        return new HealthStatus(status, props.name(), version, now, props.businessTimeZone().getId(), hospitalTime,
                db);
    }
}
