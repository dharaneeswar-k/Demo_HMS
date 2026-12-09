package com.nallam.hms.modules.access.repository;

import java.util.List;
import java.util.Optional;

import com.nallam.hms.modules.access.domain.UserAccount;

import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

public interface UserAccountRepository extends JpaRepository<UserAccount, Long> {

    @EntityGraph(attributePaths = "role")
    Optional<UserAccount> findByUsername(String username);

    @EntityGraph(attributePaths = "role")
    Optional<UserAccount> findWithRoleById(Long id);

    boolean existsByUsername(String username);

    /** [role id, number of active users] for the access matrix. */
    @Query("select u.role.id, count(u) from UserAccount u where u.active = true group by u.role.id")
    List<Object[]> countActiveByRole();
}
