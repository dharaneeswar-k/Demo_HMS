package com.nallam.hms.architecture;

import static com.tngtech.archunit.lang.syntax.ArchRuleDefinition.noClasses;

import com.tngtech.archunit.core.importer.ImportOption;
import com.tngtech.archunit.junit.AnalyzeClasses;
import com.tngtech.archunit.junit.ArchTest;
import com.tngtech.archunit.lang.ArchRule;

/**
 * Layering rules (docs/production/ARCHITECTURE.md section 3). They fail the build when broken, so the structure
 * stays the same as modules are added.
 */
@AnalyzeClasses(packages = "com.nallam.hms", importOptions = ImportOption.DoNotIncludeTests.class)
class ArchitectureTest {

    /** Shared code never depends on a feature module. */
    @ArchTest
    static final ArchRule commonDoesNotDependOnModules = noClasses()
            .that().resideInAPackage("com.nallam.hms.common..")
            .should().dependOnClassesThat().resideInAPackage("com.nallam.hms.modules..");

    /** Controllers talk to services, never straight to repositories. */
    @ArchTest
    static final ArchRule controllersDoNotUseRepositories = noClasses()
            .that().resideInAPackage("..api..")
            .should().dependOnClassesThat().resideInAPackage("..repository..");

    /** Services and repositories never depend on the web layer. */
    @ArchTest
    static final ArchRule lowerLayersDoNotUseApi = noClasses()
            .that().resideInAnyPackage("..service..", "..repository..", "..domain..")
            .and().resideInAPackage("com.nallam.hms.modules..")
            .should().dependOnClassesThat().resideInAPackage("com.nallam.hms.modules..api..");
}
