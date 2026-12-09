package com.nallam.hms.modules.system;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZoneOffset;

import com.nallam.hms.common.config.HmsProperties;
import com.nallam.hms.modules.system.repository.SystemInfoRepository;
import com.nallam.hms.modules.system.service.HealthService;
import com.nallam.hms.modules.system.service.HealthStatus;

import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.boot.info.BuildProperties;
import org.springframework.dao.DataAccessResourceFailureException;
import org.springframework.jdbc.core.JdbcTemplate;

/** The health check must answer DOWN (not crash) when MySQL is unreachable. */
class HealthServiceTest {

    @Test
    @SuppressWarnings("unchecked")
    void databaseDownGivesDownStatusInHospitalTime() {
        JdbcTemplate jdbc = mock(JdbcTemplate.class);
        when(jdbc.queryForObject(anyString(), eq(String.class)))
                .thenThrow(new DataAccessResourceFailureException("Communications link failure"));
        HmsProperties props = new HmsProperties("Nallam HMS", ZoneId.of("Asia/Kolkata"),
                new HmsProperties.Cors(java.util.List.of()), null, null, null); // sign-in settings not used here
        Clock clock = Clock.fixed(Instant.parse("2026-12-08T18:45:00Z"), ZoneOffset.UTC);

        HealthService service = new HealthService(jdbc, mock(Flyway.class), mock(SystemInfoRepository.class), props,
                clock, mock(ObjectProvider.class));
        HealthStatus status = service.check();

        assertThat(status.status()).isEqualTo("DOWN");
        assertThat(status.database().status()).isEqualTo("DOWN");
        assertThat(status.database().schemaVersion()).isNull();
        assertThat(status.version()).isEqualTo("dev");
        // 18:45 UTC = 00:15 next day in India: the business day must use hospital time
        assertThat(status.hospitalTime().toString()).isEqualTo("2026-12-09T00:15");
    }
}
