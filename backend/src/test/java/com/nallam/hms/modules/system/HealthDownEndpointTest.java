package com.nallam.hms.modules.system;

import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.Instant;
import java.time.LocalDateTime;

import com.nallam.hms.modules.system.service.HealthService;
import com.nallam.hms.modules.system.service.HealthStatus;
import com.nallam.hms.support.IntegrationTest;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

@IntegrationTest
class HealthDownEndpointTest {

    @Autowired
    MockMvc mvc;

    @MockitoBean
    HealthService health;

    @Test
    void databaseDownAnswers503WithTheFacts() throws Exception {
        when(health.check()).thenReturn(new HealthStatus("DOWN", "Nallam HMS", "dev", Instant.now(), "Asia/Kolkata",
                LocalDateTime.now(), new HealthStatus.Database("DOWN", "MySQL", null, null, null)));
        mvc.perform(get("/api/v1/health"))
                .andExpect(status().isServiceUnavailable())
                .andExpect(jsonPath("$.data.status").value("DOWN"))
                .andExpect(jsonPath("$.data.database.status").value("DOWN"));
    }
}
