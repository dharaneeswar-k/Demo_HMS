package com.nallam.hms.modules.auth.service;

import java.util.List;

import com.nallam.hms.common.config.HmsProperties;
import com.nallam.hms.modules.access.service.AccessService;
import com.nallam.hms.modules.access.service.NewUser;
import com.nallam.hms.modules.access.service.UserView;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.stereotype.Component;

/**
 * Creates accounts on an empty database at start-up. No password is ever stored in a migration.
 * <ul>
 *   <li>Laptops ({@code local} profile, {@code hms.demo-accounts.enabled=true}): the prototype's 13 accounts with the
 *       demo password, so both developers can sign in as any role.</li>
 *   <li>A real server: set {@code HMS_BOOTSTRAP_ADMIN_PASSWORD} for the first start only. One Super Admin is created
 *       and must change the password at first sign-in.</li>
 * </ul>
 * Nothing happens when any user already exists.
 */
@Component
public class AccountSeeder implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(AccountSeeder.class);

    /** The prototype's accounts (data/users.json), same usernames and roles. */
    static final List<NewUser> DEMO_ACCOUNTS = List.of(
            new NewUser("owner", "Dr. Meenakshi Sundaram", "Director & Consultant Pathologist", "+91 90000 33333", "SUPER_ADMIN"),
            new NewUser("admin", "Anitha Rajendran", "Hospital Administrator", "+91 90000 10101", "ADMIN"),
            new NewUser("reception", "Divya Shankar", "Front Office Executive", "+91 90000 55555", "RECEPTION"),
            new NewUser("saranya", "Saranya Murthy", "Billing Executive (evening)", "+91 90000 66666", "RECEPTION"),
            new NewUser("pharmacy", "Kavitha Selvam", "Pharmacist", "+91 90000 11111", "PHARMACY_STAFF"),
            new NewUser("ravi", "Ravi Kumar", "Pharmacy Assistant", "+91 90000 44444", "PHARMACY_STAFF"),
            new NewUser("store", "Arun Prakash", "Store Incharge", "+91 90000 22222", "STORE_INCHARGE"),
            new NewUser("lab", "Vignesh Raj", "Lab Technician (DMLT)", "+91 90000 77777", "LAB"),
            new NewUser("mrd", "Karthik Selvan", "Medical Records Officer", "+91 90000 99999", "MRD"),
            new NewUser("service", "Sr. Jency Mary", "Staff Nurse - procedure room", "+91 90000 88888", "SERVICE_COUNTER"),
            new NewUser("doctor", "Dr. A. Ravichandran", "Consultant Physician (General Medicine)", "+91 90000 66666", "DOCTOR"),
            new NewUser("nurse", "Priya Ramesh", "Staff Nurse (Ward In-charge)", "+91 90000 77777", "NURSE"),
            new NewUser("billing", "Suresh Kannan", "Billing Executive", "+91 90000 88888", "BILLING"));

    private final AccessService access;
    private final AuthService auth;
    private final HmsProperties props;

    public AccountSeeder(AccessService access, AuthService auth, HmsProperties props) {
        this.access = access;
        this.auth = auth;
        this.props = props;
    }

    @Override
    public void run(ApplicationArguments args) {
        if (access.anyUserExists()) {
            return;
        }
        if (props.demoAccounts().enabled()) {
            for (NewUser account : DEMO_ACCOUNTS) {
                UserView user = access.createUser(account);
                auth.createCredential(user.id(), props.demoAccounts().password(), false);
            }
            log.warn("Created {} demo accounts (laptop only). Never enable hms.demo-accounts on a real server.",
                    DEMO_ACCOUNTS.size());
        } else if (!props.bootstrap().adminPassword().isBlank()) {
            UserView admin = access.createUser(new NewUser(props.bootstrap().adminUsername(), "Super Admin",
                    "System administrator", null, "SUPER_ADMIN"));
            auth.createCredential(admin.id(), props.bootstrap().adminPassword(), true);
            log.warn("Created the first Super Admin '{}'. It must change its password at first sign-in. "
                    + "Remove HMS_BOOTSTRAP_ADMIN_PASSWORD now.", admin.username());
        } else {
            log.warn("No user accounts exist. Set HMS_BOOTSTRAP_ADMIN_PASSWORD to create the first Super Admin.");
        }
    }
}
