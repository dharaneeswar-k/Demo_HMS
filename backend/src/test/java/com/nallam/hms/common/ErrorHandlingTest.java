package com.nallam.hms.common;

import static org.hamcrest.Matchers.not;
import static org.hamcrest.Matchers.containsString;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.nallam.hms.support.IntegrationTest;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.security.test.context.support.WithMockUser;
import org.springframework.test.web.servlet.MockMvc;

/** Every error comes back as { "error": { code, message, details, path, timestamp, requestId } }. */
@IntegrationTest
@WithMockUser(username = "reception", authorities = {"patient.view"})
class ErrorHandlingTest {

    @Autowired
    MockMvc mvc;

    @Test
    void successUsesDataEnvelope() throws Exception {
        mvc.perform(post("/api/v1/test-probe/validate").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"Kavya\",\"phone\":\"9876543210\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data").value("ok Kavya"))
                .andExpect(jsonPath("$.meta").doesNotExist());
    }

    @Test
    void validationErrorListsEachField() throws Exception {
        mvc.perform(post("/api/v1/test-probe/validate").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"\",\"phone\":\"12345\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.code").value("VALIDATION_FAILED"))
                .andExpect(jsonPath("$.error.message").value("Please correct the marked fields."))
                .andExpect(jsonPath("$.error.details.length()").value(2))
                .andExpect(jsonPath("$.error.details[?(@.field=='name')].message").value("Name is required"))
                .andExpect(jsonPath("$.error.details[?(@.field=='phone')].message")
                        .value("Enter a 10-digit Indian mobile number"))
                .andExpect(jsonPath("$.error.path").value("/api/v1/test-probe/validate"))
                .andExpect(jsonPath("$.error.timestamp").isString())
                .andExpect(jsonPath("$.error.requestId").isString());
    }

    @Test
    void malformedJsonIs400() throws Exception {
        mvc.perform(post("/api/v1/test-probe/validate").contentType(MediaType.APPLICATION_JSON).content("{oops"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.code").value("MALFORMED_REQUEST"));
    }

    @Test
    void wrongMediaTypeIs415() throws Exception {
        mvc.perform(post("/api/v1/test-probe/validate").contentType(MediaType.TEXT_PLAIN).content("x"))
                .andExpect(status().isUnsupportedMediaType())
                .andExpect(jsonPath("$.error.code").value("UNSUPPORTED_MEDIA_TYPE"));
    }

    @Test
    void businessRuleIs409WithItsOwnCode() throws Exception {
        mvc.perform(get("/api/v1/test-probe/business"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.error.code").value("LR-3"))
                .andExpect(jsonPath("$.error.message").value("Payment is not cleared - collect the balance first."));
    }

    @Test
    void notFoundIs404() throws Exception {
        mvc.perform(get("/api/v1/test-probe/missing"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.error.code").value("NOT_FOUND"))
                .andExpect(jsonPath("$.error.message").value("Patient NH-UH-000000 was not found."));
    }

    @Test
    void unknownAddressIs404() throws Exception {
        mvc.perform(get("/api/v1/no-such-thing"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.error.code").value("NOT_FOUND"));
    }

    @Test
    void wrongMethodIs405() throws Exception {
        mvc.perform(post("/api/v1/test-probe/business"))
                .andExpect(status().isMethodNotAllowed())
                .andExpect(jsonPath("$.error.code").value("METHOD_NOT_ALLOWED"));
    }

    @Test
    void serverFaultHidesInternalDetail() throws Exception {
        mvc.perform(get("/api/v1/test-probe/boom"))
                .andExpect(status().isInternalServerError())
                .andExpect(jsonPath("$.error.code").value("INTERNAL_ERROR"))
                .andExpect(content().string(not(containsString("secret internal detail"))));
    }

    @Test
    void missingPermissionIs403() throws Exception {
        mvc.perform(get("/api/v1/test-probe/needs-permission"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.error.code").value("FORBIDDEN"))
                .andExpect(jsonPath("$.error.message").value("You are not allowed to do this."));
    }

    @Test
    @WithMockUser(username = "reception", authorities = {"patient.register"})
    void permissionGrantedPasses() throws Exception {
        mvc.perform(get("/api/v1/test-probe/needs-permission"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data").value("allowed"));
    }
}
