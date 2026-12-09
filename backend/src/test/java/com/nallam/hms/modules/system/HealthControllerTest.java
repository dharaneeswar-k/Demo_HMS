package com.nallam.hms.modules.system;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;
import static org.hamcrest.Matchers.startsWith;

import com.nallam.hms.support.IntegrationTest;

import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.test.web.servlet.MockMvc;

@IntegrationTest
class HealthControllerTest {

    @Autowired
    MockMvc mvc;

    @Autowired
    Flyway flyway;

    @Test
    void healthIsPublicAndReportsDatabaseAndSchema() throws Exception {
        mvc.perform(get("/api/v1/health"))
                .andExpect(status().isOk())
                .andExpect(header().exists("X-Request-Id"))
                .andExpect(jsonPath("$.data.status").value("UP"))
                .andExpect(jsonPath("$.data.application").value("Nallam HMS"))
                .andExpect(jsonPath("$.data.businessTimeZone").value("Asia/Kolkata"))
                .andExpect(jsonPath("$.data.serverTime").isString())
                .andExpect(jsonPath("$.data.hospitalTime").isString())
                .andExpect(jsonPath("$.data.database.status").value("UP"))
                .andExpect(jsonPath("$.data.database.product").value("MySQL"))
                .andExpect(jsonPath("$.data.database.version", startsWith("8.")))
                .andExpect(jsonPath("$.data.database.schemaVersion")
                        .value(flyway.info().current().getVersion().getVersion()))
                .andExpect(jsonPath("$.data.database.baseline").value("Project setup (Phase 1, Day 2)"))
                .andExpect(jsonPath("$.error").doesNotExist());
    }

    @Test
    void actuatorHealthIsPublicForServerMonitoring() throws Exception {
        mvc.perform(get("/actuator/health"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("UP"));
    }
}
