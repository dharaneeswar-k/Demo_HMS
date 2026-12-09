package com.nallam.hms.modules.system.api;

import com.nallam.hms.common.api.ApiResponse;
import com.nallam.hms.modules.system.service.HealthService;
import com.nallam.hms.modules.system.service.HealthStatus;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** {@code GET /api/v1/health} - public. 200 when everything is up, 503 when the database cannot be reached. */
@RestController
@RequestMapping("/api/v1/health")
public class HealthController {

    private final HealthService health;

    public HealthController(HealthService health) {
        this.health = health;
    }

    @GetMapping
    @PreAuthorize("permitAll()")
    public ResponseEntity<ApiResponse<HealthStatus>> health() {
        HealthStatus status = health.check();
        HttpStatus http = "UP".equals(status.status()) ? HttpStatus.OK : HttpStatus.SERVICE_UNAVAILABLE;
        return ResponseEntity.status(http).body(ApiResponse.of(status));
    }
}
