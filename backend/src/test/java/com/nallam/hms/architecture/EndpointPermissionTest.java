package com.nallam.hms.architecture;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import java.util.Map;

import com.nallam.hms.support.IntegrationTest;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.core.annotation.AnnotatedElementUtils;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.method.HandlerMethod;
import org.springframework.web.servlet.mvc.method.RequestMappingInfo;
import org.springframework.web.servlet.mvc.method.annotation.RequestMappingHandlerMapping;

/**
 * P1-02 "every endpoint has @PreAuthorize": each API method in a module must say who may call it - a permission code,
 * {@code isAuthenticated()} or, for the short public list, {@code permitAll()}. A new endpoint without it fails the
 * build, so no screen can rely on a hidden button alone.
 */
@IntegrationTest
class EndpointPermissionTest {

    @Autowired
    @Qualifier("requestMappingHandlerMapping")
    RequestMappingHandlerMapping mappings;

    @Test
    void everyModuleEndpointDeclaresWhoMayCallIt() {
        Map<RequestMappingInfo, HandlerMethod> all = mappings.getHandlerMethods();
        List<String> moduleEndpoints = all.entrySet().stream()
                .filter(e -> e.getValue().getBeanType().getPackageName().startsWith("com.nallam.hms.modules"))
                .map(e -> e.getKey() + " -> " + e.getValue())
                .toList();
        assertThat(moduleEndpoints).as("module endpoints found").isNotEmpty();

        List<String> missing = all.entrySet().stream()
                .filter(e -> e.getValue().getBeanType().getPackageName().startsWith("com.nallam.hms.modules"))
                .filter(e -> !AnnotatedElementUtils.hasAnnotation(e.getValue().getMethod(), PreAuthorize.class)
                        && !AnnotatedElementUtils.hasAnnotation(e.getValue().getBeanType(), PreAuthorize.class))
                .map(e -> e.getKey() + " -> " + e.getValue())
                .toList();
        assertThat(missing).as("endpoints without @PreAuthorize").isEmpty();
    }

    @Test
    void onlyTheKnownEndpointsArePublic() {
        List<String> publicOnes = mappings.getHandlerMethods().entrySet().stream()
                .filter(e -> e.getValue().getBeanType().getPackageName().startsWith("com.nallam.hms.modules"))
                .filter(e -> {
                    PreAuthorize p = AnnotatedElementUtils.findMergedAnnotation(e.getValue().getMethod(), PreAuthorize.class);
                    return p != null && p.value().replace(" ", "").equals("permitAll()");
                })
                .flatMap(e -> e.getKey().getPathPatternsCondition().getPatternValues().stream())
                .sorted()
                .toList();
        assertThat(publicOnes).containsExactly("/api/v1/auth/login", "/api/v1/health");
    }
}
