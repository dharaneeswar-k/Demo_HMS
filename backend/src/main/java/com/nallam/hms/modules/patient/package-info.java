/**
 * Common box: Patient - registration, Patient ID, duplicate check, search, card.
 *
 * <p>Roadmap: Phase 2. Owner: Sujith (card: Dharaneeswar). Not built yet - this file marks where the module lives.
 *
 * <p>Layout inside every module: {@code api} (controllers + request / response records), {@code service}
 * (business rules, one {@code @Transactional} method per action), {@code domain} (JPA entities extending
 * {@code BaseEntity}), {@code repository} (Spring Data). Modules never call each other's services directly; they
 * share data through the common boxes (patient, orders, payment, stock, approvals) - see docs/production/ARCHITECTURE.md.
 */
package com.nallam.hms.modules.patient;
