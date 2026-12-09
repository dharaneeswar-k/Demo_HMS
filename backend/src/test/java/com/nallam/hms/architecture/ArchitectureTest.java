package com.nallam.hms.architecture;

import static com.tngtech.archunit.lang.syntax.ArchRuleDefinition.classes;
import static com.tngtech.archunit.lang.syntax.ArchRuleDefinition.noClasses;

import com.tngtech.archunit.core.domain.Dependency;
import com.tngtech.archunit.core.domain.JavaClass;

import com.tngtech.archunit.core.importer.ImportOption;
import com.tngtech.archunit.junit.AnalyzeClasses;
import com.tngtech.archunit.junit.ArchTest;
import com.tngtech.archunit.lang.ArchCondition;
import com.tngtech.archunit.lang.ArchRule;
import com.tngtech.archunit.lang.ConditionEvents;
import com.tngtech.archunit.lang.SimpleConditionEvent;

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

    /**
     * A module may use another module only through that module's {@code service} package (its public methods and
     * records), never its entities, repositories or controllers. Example: auth calls {@code AccessService}, not
     * {@code UserAccountRepository}.
     */
    @ArchTest
    static final ArchRule modulesMeetOnlyThroughServices = classes()
            .that().resideInAPackage("com.nallam.hms.modules..")
            .should(new ArchCondition<JavaClass>("use other modules only through their service package") {
                @Override
                public void check(JavaClass item, ConditionEvents events) {
                    String own = moduleOf(item.getPackageName());
                    for (Dependency d : item.getDirectDependenciesFromSelf()) {
                        String target = d.getTargetClass().getBaseComponentType().getPackageName();
                        if (!target.startsWith(MODULES)) {
                            continue;
                        }
                        String other = moduleOf(target);
                        if (!other.equals(own) && !target.equals(MODULES + other + ".service")) {
                            events.add(SimpleConditionEvent.violated(d, d.getDescription()));
                        }
                    }
                }
            });

    private static final String MODULES = "com.nallam.hms.modules.";

    private static String moduleOf(String packageName) {
        String rest = packageName.substring(MODULES.length());
        int dot = rest.indexOf('.');
        return dot < 0 ? rest : rest.substring(0, dot);
    }
}
