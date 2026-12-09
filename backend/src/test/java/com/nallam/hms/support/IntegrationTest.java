package com.nallam.hms.support;

import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;

import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.ActiveProfiles;

/**
 * Full application on the real MySQL test database ({@code nallam_hms_test}), with MockMvc.
 * The schema is rebuilt from the Flyway migrations once per test run ({@link TestFlywayConfig}).
 * {@link TestAccounts} creates signed-in users of any role.
 */
@Target(ElementType.TYPE)
@Retention(RetentionPolicy.RUNTIME)
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Import({TestFlywayConfig.class, TestAccounts.class})
public @interface IntegrationTest {
}
