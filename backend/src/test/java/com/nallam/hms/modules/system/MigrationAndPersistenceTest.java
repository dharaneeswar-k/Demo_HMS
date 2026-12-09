package com.nallam.hms.modules.system;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Instant;
import java.time.temporal.ChronoUnit;

import com.nallam.hms.modules.system.domain.SystemInfo;
import com.nallam.hms.modules.system.repository.SystemInfoRepository;
import com.nallam.hms.support.IntegrationTest;

import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;

/** All Flyway migrations ran, the table follows the conventions, and BaseEntity's audit columns are filled automatically. */
@IntegrationTest
class MigrationAndPersistenceTest {

    @Autowired
    Flyway flyway;

    @Autowired
    JdbcTemplate jdbc;

    @Autowired
    SystemInfoRepository repo;

    @Test
    void allMigrationsApplied() {
        // every file in db/migration ran, in order, and none is waiting or failed
        java.io.File[] files = new java.io.File("src/main/resources/db/migration")
                .listFiles((dir, name) -> name.matches("V\\d+__.+\\.sql"));
        assertThat(files).isNotEmpty();
        assertThat(flyway.info().applied()).hasSize(files.length);
        assertThat(flyway.info().current().getVersion().getVersion()).isEqualTo(String.valueOf(files.length));
        assertThat(flyway.info().pending()).isEmpty();
        assertThat(repo.findByKey("schema.baseline")).isPresent();
        assertThat(repo.findByKey("storage.time_zone")).get().extracting(SystemInfo::getValue).isEqualTo("UTC");
    }

    @Test
    void tableUsesInnoDbAndUtf8mb4() {
        String engine = jdbc.queryForObject(
                "SELECT ENGINE FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'system_info'",
                String.class);
        String collation = jdbc.queryForObject(
                "SELECT TABLE_COLLATION FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'system_info'",
                String.class);
        String createdAtType = jdbc.queryForObject(
                "SELECT COLUMN_TYPE FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'system_info' AND COLUMN_NAME = 'created_at'",
                String.class);
        assertThat(engine).isEqualTo("InnoDB");
        assertThat(collation).startsWith("utf8mb4");
        assertThat(createdAtType).isEqualTo("datetime(3)");
    }

    @Test
    @Transactional
    void baseEntityFillsAuditColumnsAndVersion() {
        Instant before = Instant.now().truncatedTo(ChronoUnit.SECONDS);
        SystemInfo saved = repo.saveAndFlush(new SystemInfo("test.key", "Tamil: வணக்கம்"));
        assertThat(saved.getId()).isNotNull();
        assertThat(saved.getCreatedAt()).isAfterOrEqualTo(before);
        assertThat(saved.getUpdatedAt()).isNotNull();
        assertThat(saved.getCreatedBy()).isNull(); // no signed-in user in this test
        assertThat(saved.getVersion()).isZero();
        String stored = jdbc.queryForObject("SELECT info_value FROM system_info WHERE info_key = 'test.key'",
                String.class);
        assertThat(stored).isEqualTo("Tamil: வணக்கம்");
    }
}
